// Caricare uno o più casi nel catalogo, da file o da testo incollato.
//
// Il corpo porta i testi (il browser li legge dal disco dell'utente quando
// sceglie i file: il server non riceve un percorso, riceve il contenuto, e non
// può leggere file arbitrari della macchina). Ogni testo passa per il parser
// prima di essere scritto; un testo che non parsa è scartato con riga e
// messaggio e nulla viene scritto.

import { NextResponse } from "next/server";
import { ammesso } from "../../../../lib/api";
import { caricaCasi, type FileDaCaricare } from "../../../../lib/casi";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Il tetto di un caricamento: oltre, la richiesta è rifiutata invece di essere troncata. */
const MASSIMO_FILE = 50;
const MASSIMO_BYTE = 2 * 1024 * 1024;

export async function POST(request: Request) {
  const diniego = await ammesso(request);
  if (diniego) return NextResponse.json({ ok: false, error: diniego.messaggio }, { status: diniego.stato });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Il corpo della richiesta non è JSON." }, { status: 400 });
  }
  const b = body as Record<string, unknown>;
  const grezzi = Array.isArray(b.files) ? b.files : [];
  if (grezzi.length === 0) {
    return NextResponse.json({ ok: false, error: "Nessun file da caricare." }, { status: 400 });
  }
  if (grezzi.length > MASSIMO_FILE) {
    return NextResponse.json(
      { ok: false, error: `Troppi file in un caricamento solo (${grezzi.length}): il massimo è ${MASSIMO_FILE}.` },
      { status: 400 }
    );
  }

  const files: FileDaCaricare[] = [];
  let byte = 0;
  for (const g of grezzi) {
    const f = g as Record<string, unknown>;
    if (typeof f.nome !== "string" || typeof f.contenuto !== "string") {
      return NextResponse.json(
        { ok: false, error: "Ogni file deve avere «nome» e «contenuto» (testo)." },
        { status: 400 }
      );
    }
    byte += Buffer.byteLength(f.contenuto, "utf8");
    files.push({ nome: f.nome, contenuto: f.contenuto });
  }
  if (byte > MASSIMO_BYTE) {
    return NextResponse.json(
      { ok: false, error: "Il caricamento supera i 2 MB: nessun file è stato scritto." },
      { status: 413 }
    );
  }

  const rinomina: Record<string, string> = {};
  if (b.rinomina && typeof b.rinomina === "object") {
    for (const [k, v] of Object.entries(b.rinomina as Record<string, unknown>)) {
      if (typeof v === "string") rinomina[k] = v;
    }
  }

  const esito = await caricaCasi({
    files,
    cartella: typeof b.cartella === "string" ? b.cartella : "",
    rinomina,
  });

  // 200 anche con qualche scarto: l'esito dice per ogni file che cosa è
  // successo, e l'elenco misto è il caso normale di un caricamento multiplo.
  // 409 solo se nessuno è entrato perché tutti i nomi erano occupati: lì il
  // client deve chiedere un nome diverso prima di riprovare.
  //
  // `ok` dice se *almeno un* file è entrato. Non è un giudizio sull'operazione:
  // è ciò che permette al client di distinguere «niente è passato» da «qualcosa
  // è passato e qualcosa no» senza dedurlo dalla forma della risposta.
  const risposta = { ok: esito.caricati.length > 0, ...esito };
  if (esito.caricati.length === 0 && esito.scartati.length > 0 && esito.scartati.every((s) => s.motivo === "nome-esistente")) {
    return NextResponse.json(risposta, { status: 409 });
  }
  return NextResponse.json(risposta);
}
