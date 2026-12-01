// Le impostazioni in scrittura: cambiare l'icona di una dimensione.
//
// Corpo: `{ dimensione, icona }` per cambiare una dimensione sola, oppure
// `{ ripristina: true }` per tornare a tutte le predefinite. Un id che non
// appartiene al set curato di quella dimensione è rifiutato (400), non
// sostituito in silenzio con il default.
//
// Come tutte le scritture del tool, il permesso si chiede prima di leggere il
// corpo (`ammesso` di `lib/api.ts`): aggiungere l'autenticazione dopo non
// richiede di riscrivere questa rotta.

import { NextResponse } from "next/server";
import { ammesso } from "../../../../lib/api";
import { scriviIcona, ripristinaIcone, IconaNonAmmessa } from "../../../../lib/impostazioni";
import { DIMENSIONI, type Dimensione } from "@ragio/core";
import { iconaAmmessa } from "../../../../lib/icone";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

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

  if (b.ripristina === true) {
    try {
      const impostazioni = await ripristinaIcone();
      return NextResponse.json({ ok: true, impostazioni });
    } catch (e) {
      return NextResponse.json(
        { ok: false, error: e instanceof Error ? e.message : "impostazioni non scritte" },
        { status: 500 }
      );
    }
  }

  const dimensione = b.dimensione;
  const icona = b.icona;
  if (typeof dimensione !== "string" || typeof icona !== "string") {
    return NextResponse.json({ ok: false, error: "Servono la dimensione e l'icona." }, { status: 400 });
  }
  if (!DIMENSIONI.includes(dimensione as Dimensione)) {
    return NextResponse.json({ ok: false, error: `«${dimensione}» non è una dimensione.` }, { status: 400 });
  }
  if (!iconaAmmessa(dimensione as Dimensione, icona)) {
    return NextResponse.json(
      { ok: false, error: `«${icona}» non è fra le icone previste per questa dimensione.` },
      { status: 400 }
    );
  }

  try {
    const { impostazioni, scarti } = await scriviIcona({ dimensione, icona });
    return NextResponse.json({ ok: true, impostazioni, scarti });
  } catch (e) {
    if (e instanceof IconaNonAmmessa) {
      return NextResponse.json({ ok: false, error: e.message }, { status: 400 });
    }
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "impostazioni non scritte" },
      { status: 500 }
    );
  }
}
