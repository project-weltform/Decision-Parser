// Il catalogo per il modale: i casi con i loro numeri, le cartelle, e i numeri
// che servono all'albero (revisioni e obiezioni di ciascun caso).
//
// Letto dal disco a ogni richiesta, come tutto il resto del catalogo: nessuna
// cache, così un file aggiunto a mano compare senza ricaricare il server.

import { NextResponse } from "next/server";
import { cartelle } from "../../../lib/salvataggio";
import { casesDir, readCartelle, readCatalog } from "../../../lib/catalog";
import { contaObiezioniPerCaso } from "../../../lib/store";
import { listaRevisioni } from "../../../lib/salvataggio";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const casi = await readCatalog();
    const cartelle_ = await readCartelle();
    // i numeri che l'albero mostra accanto a ogni caso: revisioni e obiezioni
    const obiezioni = await contaObiezioniPerCaso().catch(() => new Map<string, number>());
    const conNumeri = [];
    for (const c of casi) {
      conNumeri.push({
        ...c,
        revisioni: (await listaRevisioni(c.id)).length,
        obiezioni: obiezioni.get(c.id) ?? 0,
      });
    }
    return NextResponse.json(
      {
        ok: true,
        dir: casesDir(),
        data: cartelle()?.data ?? null,
        casi: conNumeri,
        cartelle: cartelle_,
      },
      { headers: { "cache-control": "no-store" } }
    );
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "catalogo non leggibile" },
      { status: 500 }
    );
  }
}
