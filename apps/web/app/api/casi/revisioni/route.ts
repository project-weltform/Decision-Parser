// Le revisioni di un caso, dalla più recente, con il testo integrale di ognuna.
//
// Il testo viaggia con l'elenco perché la vista delle revisioni deve poter
// mostrare una versione e confrontarla con il file attuale senza una seconda
// richiesta per ogni riga dell'elenco, e perché i casi qui sono testi brevi.

import { NextResponse } from "next/server";
import { promises as fs } from "node:fs";
import { join } from "node:path";
import { diffRighe, conteggioDiff } from "../../../../lib/diff";
import { cartelle, idValido, impronta, listaRevisioni, testoRevisione } from "../../../../lib/salvataggio";
import { nomeFile } from "../../../../lib/percorsi";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !idValido(id)) {
    return NextResponse.json({ ok: false, error: "identificatore non valido" }, { status: 400 });
  }
  const base = cartelle();
  if (!base) {
    return NextResponse.json({ ok: false, error: "cartella dei casi non trovata" }, { status: 500 });
  }

  const revisioni = await listaRevisioni(id);
  const conTesto = [];
  for (const r of revisioni) {
    const testo = await testoRevisione(id, r.id);
    if (testo === null) continue;
    conTesto.push({ ...r, testo });
  }

  let attuale: { source: string; impronta: string } | null = null;
  try {
    const source = await fs.readFile(join(base.casi, nomeFile(id)), "utf8");
    attuale = { source, impronta: impronta(source) };
  } catch {
    attuale = null;
  }

  // quanto la revisione più recente differisce dal file attuale: serve alla
  // finestra delle revisioni per dire subito se c'è lavoro non conservato
  const ultima = conTesto[0];
  const versoAttuale = ultima && attuale ? conteggioDiff(diffRighe(ultima.testo, attuale.source)) : null;

  return NextResponse.json({ ok: true, id, revisioni: conTesto, attuale, versoAttuale });
}
