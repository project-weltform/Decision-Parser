// Creare un caso nuovo dal modello minimo, con il nome e la cartella scelti
// dall'utente. Il testo del modello si verifica con il parser prima della
// scrittura (lib/casi.ts), quindi un caso appena creato parsa sempre.

import { NextResponse } from "next/server";
import { ammesso } from "../../../../lib/api";
import { creaCaso, creaCartella } from "../../../../lib/casi";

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
  if (typeof b.nome !== "string" || b.nome.trim() === "") {
    return NextResponse.json({ ok: false, motivo: "nome-non-valido", messaggio: "Serve il nome del caso." }, { status: 400 });
  }

  // una cartella nuova si può chiedere insieme al caso: se c'è, si crea prima
  if (typeof b.nuovaCartella === "string" && b.nuovaCartella.trim() !== "") {
    const cartella = await creaCartella({
      nome: b.nuovaCartella,
      dentro: typeof b.cartella === "string" ? b.cartella : "",
    });
    if (!cartella.ok) return NextResponse.json(cartella, { status: 400 });
  }

  const esito = await creaCaso({
    nome: b.nome,
    titolo: typeof b.titolo === "string" ? b.titolo : undefined,
    cartella: typeof b.cartella === "string" ? b.cartella : "",
    contenuto: typeof b.contenuto === "string" ? b.contenuto : undefined,
  });
  if (esito.ok) return NextResponse.json(esito, { status: 201 });

  const status =
    esito.motivo === "nome-esistente" ? 409 : esito.motivo === "non-parsabile" ? 422 : esito.motivo === "illeggibile" ? 500 : 400;
  return NextResponse.json(esito, { status });
}
