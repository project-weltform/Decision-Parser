// Il corpus come dato strutturato, letto dal disco a ogni richiesta.
//
// È l'accesso che rende il corpus trattabile con altri strumenti: casi,
// elementi, reperti, obiezioni, conteggi. Un ricercatore lo scarica e lo apre
// con quello che vuole. La forma è quella dei moduli di `lib/corpus.ts`, non
// una seconda rappresentazione: gli stessi numeri della pagina, con i nomi
// espliciti delle chiavi.

import { NextResponse } from "next/server";
import { corpusComeDato } from "../../../lib/corpus-letto";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    return NextResponse.json(await corpusComeDato(), {
      headers: {
        // un dato letto adesso: nessuna cache, nessuna versione stantia
        "cache-control": "no-store",
      },
    });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "corpus non leggibile" },
      { status: 500 }
    );
  }
}
