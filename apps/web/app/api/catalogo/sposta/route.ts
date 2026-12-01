// Spostare un caso in un'altra cartella: il file, il suo storico delle
// revisioni e le sue obiezioni si muovono insieme (lib/casi.ts).

import { NextResponse } from "next/server";
import { ammesso } from "../../../../lib/api";
import { spostaCaso } from "../../../../lib/casi";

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
  if (typeof b.id !== "string" || typeof b.cartella !== "string") {
    return NextResponse.json({ ok: false, error: "Servono «id» (il caso) e «cartella» (dove va)." }, { status: 400 });
  }
  const esito = await spostaCaso({
    id: b.id,
    cartella: b.cartella,
    nome: typeof b.nome === "string" ? b.nome : undefined,
  });
  if (esito.ok) return NextResponse.json(esito);
  const status =
    esito.motivo === "nome-esistente" ? 409 : esito.motivo === "caso-assente" || esito.motivo === "cartella-assente" ? 404 : esito.motivo === "illeggibile" ? 500 : 400;
  return NextResponse.json(esito, { status });
}
