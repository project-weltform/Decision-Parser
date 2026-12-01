// Stato corrente di un caso: testo su disco, impronta e quante revisioni ha.
//
// L'id è un percorso relativo (`storici/vajont-1963`), quindi viaggia in query
// string e non nel percorso dell'URL: le rotte di questo progetto non mettono
// un id che contiene barre nella parte di percorso, dove il router la
// spezzerebbe.

import { NextResponse } from "next/server";
import { promises as fs } from "node:fs";
import { join } from "node:path";
import { cartelle, idValido, impronta, listaRevisioni } from "../../../../lib/salvataggio";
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
  try {
    const source = await fs.readFile(join(base.casi, nomeFile(id)), "utf8");
    return NextResponse.json({
      ok: true,
      id,
      file: nomeFile(id),
      source,
      impronta: impronta(source),
      revisioni: (await listaRevisioni(id)).length,
    });
  } catch (e) {
    const err = e as NodeJS.ErrnoException;
    const status = err.code === "ENOENT" ? 404 : 500;
    return NextResponse.json(
      { ok: false, error: err.code === "ENOENT" ? "il caso non esiste" : `lettura fallita: ${err.message}` },
      { status }
    );
  }
}
