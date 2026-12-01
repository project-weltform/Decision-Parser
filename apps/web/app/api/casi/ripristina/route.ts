// Ripristino di una revisione.
//
// Non è una scrittura a parte: è un salvataggio il cui contenuto viene dallo
// storico. Passa quindi dagli stessi controlli — l'impronta attesa è quella del
// file che il client ha letto, e il contenuto è parsabile perché lo era quando
// fu conservato — e la versione corrente finisce nello storico come per ogni
// altra sovrascrittura. Nessuna versione si perde.

import { NextResponse } from "next/server";
import { salvaCaso, revisioneIdValida, testoRevisione } from "../../../../lib/salvataggio";
import { ammesso } from "../../../../lib/api";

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
  if (typeof b.id !== "string" || typeof b.rev !== "string" || typeof b.improntaAttesa !== "string") {
    return NextResponse.json(
      { ok: false, error: "Servono «id», «rev» e «improntaAttesa»: l'impronta del file letto prima del ripristino." },
      { status: 400 }
    );
  }
  if (!revisioneIdValida(b.rev)) {
    return NextResponse.json({ ok: false, error: "identificatore di revisione non valido" }, { status: 400 });
  }

  const testo = await testoRevisione(b.id, b.rev);
  if (testo === null) {
    return NextResponse.json({ ok: false, error: "La revisione non esiste." }, { status: 404 });
  }

  const esito = await salvaCaso({ id: b.id, contenuto: testo, improntaAttesa: b.improntaAttesa });
  if (esito.ok) return NextResponse.json({ ...esito, ripristinata: b.rev });

  const status =
    esito.motivo === "conflitto"
      ? 409
      : esito.motivo === "non-parsabile"
        ? 422
        : esito.motivo === "caso-non-valido"
          ? 400
          : esito.motivo === "caso-assente"
            ? 404
            : 500;
  return NextResponse.json(esito, { status });
}
