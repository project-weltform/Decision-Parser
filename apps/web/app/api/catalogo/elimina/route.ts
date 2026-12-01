// Eliminare definitivamente un caso.
//
// Due passi, nell'ordine:
//
//   GET  ?id=…        che cosa sparisce: file, revisioni, obiezioni, autori
//   POST { id, conferma: "elimina", atteso: { revisioni, obiezioni } }
//
// La conferma non è un «sei sicuro?» generico: porta la parola «elimina» e i
// numeri che l'utente ha visto. Se il disco è cambiato dopo la lettura, la
// richiesta è rifiutata prima di toccare il file (lib/casi.ts).
//
// Non c'è una via di mezzo: il caso o è archiviato (recuperabile) o è
// eliminato. Il modale fa scegliere, questa rotta esegue.

import { NextResponse } from "next/server";
import { ammesso } from "../../../../lib/api";
import { eliminaCaso, cosaSiPerde } from "../../../../lib/casi";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (!id) return NextResponse.json({ ok: false, error: "Serve ?id=<caso>." }, { status: 400 });
  const esito = await cosaSiPerde(id);
  if (esito.ok) return NextResponse.json(esito, { headers: { "cache-control": "no-store" } });
  return NextResponse.json(esito, { status: esito.motivo === "caso-assente" ? 404 : 400 });
}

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
  const atteso = b.atteso as Record<string, unknown> | undefined;
  if (
    typeof b.id !== "string" ||
    typeof b.conferma !== "string" ||
    !atteso ||
    typeof atteso.revisioni !== "number" ||
    typeof atteso.obiezioni !== "number"
  ) {
    return NextResponse.json(
      { ok: false, error: "Servono «id», «conferma» (la parola «elimina») e «atteso» con revisioni e obiezioni." },
      { status: 400 }
    );
  }
  const esito = await eliminaCaso({
    id: b.id,
    conferma: b.conferma,
    atteso: { revisioni: atteso.revisioni, obiezioni: atteso.obiezioni },
  });
  if (esito.ok) return NextResponse.json(esito);
  const status =
    esito.motivo === "conflitto"
      ? 409
      : esito.motivo === "caso-assente"
        ? 404
        : esito.motivo === "illeggibile"
          ? 500
          : 400;
  return NextResponse.json(esito, { status });
}
