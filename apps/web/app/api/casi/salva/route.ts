// Salvataggio della bozza nel file del caso.
//
// Il corpo contiene «id», il testo e l'impronta del contenuto che il client
// aveva letto: se il file su disco non ha più quell'impronta, il salvataggio è
// rifiutato con 409 e nulla viene scritto. Il resto delle regole (parsabilità,
// storico, scrittura atomica) sta in lib/salvataggio.ts.
//
// Prima di leggere il corpo si chiede il permesso a `lib/api.ts`: è il punto in
// cui l'autenticazione, quando ci sarà, entrerà senza toccare questa rotta.

import { NextResponse } from "next/server";
import { salvaCaso } from "../../../../lib/salvataggio";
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
  if (typeof b.id !== "string" || typeof b.contenuto !== "string" || typeof b.improntaAttesa !== "string") {
    return NextResponse.json(
      { ok: false, error: "Servono «id», «contenuto» (testo) e «improntaAttesa» (impronta del file letto)." },
      { status: 400 }
    );
  }

  const esito = await salvaCaso({ id: b.id, contenuto: b.contenuto, improntaAttesa: b.improntaAttesa });

  if (esito.ok) return NextResponse.json(esito);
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
