// Rinominare un caso o una cartella.
//
//   { tipo: "caso", id, nome }              un caso, dentro la sua cartella
//   { tipo: "cartella", cartella, nome }    una cartella, con tutti i suoi casi
//
// Rinominare una cartella cambia l'id di ogni caso che contiene, quindi porta
// con sé storico e obiezioni di ciascuno: è la stessa operazione dello
// spostamento, applicata a tutti insieme.

import { NextResponse } from "next/server";
import { ammesso } from "../../../../lib/api";
import { rinominaCartella, spostaCaso } from "../../../../lib/casi";
import { cartellaDi } from "../../../../lib/percorsi";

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
  if (typeof b.nome !== "string") {
    return NextResponse.json({ ok: false, error: "Serve il nuovo nome." }, { status: 400 });
  }

  if (b.tipo === "cartella") {
    if (typeof b.cartella !== "string") {
      return NextResponse.json({ ok: false, error: "Serve la cartella da rinominare." }, { status: 400 });
    }
    const esito = await rinominaCartella({ cartella: b.cartella, nome: b.nome });
    if (esito.ok) return NextResponse.json(esito);
    return NextResponse.json(esito, { status: esito.motivo === "illeggibile" ? 500 : 400 });
  }

  if (typeof b.id !== "string") {
    return NextResponse.json({ ok: false, error: "Serve l'identificatore del caso." }, { status: 400 });
  }
  // rinominare è spostare nella stessa cartella con un nome diverso
  const esito = await spostaCaso({ id: b.id, cartella: cartellaDi(b.id), nome: b.nome });
  if (esito.ok) return NextResponse.json(esito);
  const status =
    esito.motivo === "nome-esistente" ? 409 : esito.motivo === "caso-assente" ? 404 : esito.motivo === "illeggibile" ? 500 : 400;
  return NextResponse.json(esito, { status });
}
