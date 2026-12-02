// Le cartelle del catalogo: crearle o eliminare una cartella vuota.
//
// Le cartelle sono organizzazione fisica su disco — sottocartelle vere dentro
// cases/ — e il catalogo le mostra come albero (GET /api/catalogo). Qui si
// creano, anche annidate (`storici/anni-60`).

import { NextResponse } from "next/server";
import { ammesso } from "../../../../lib/api";
import { creaCartella, eliminaCartella } from "../../../../lib/casi";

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
    return NextResponse.json({ ok: false, error: "Serve il nome della cartella." }, { status: 400 });
  }
  const esito = await creaCartella({
    nome: b.nome,
    dentro: typeof b.dentro === "string" ? b.dentro : "",
  });
  if (esito.ok) return NextResponse.json(esito, { status: 201 });
  const status = esito.motivo === "cartella-esistente" ? 409 : esito.motivo === "illeggibile" ? 500 : 400;
  return NextResponse.json(esito, { status });
}

export async function DELETE(request: Request) {
  const diniego = await ammesso(request);
  if (diniego) return NextResponse.json({ ok: false, error: diniego.messaggio }, { status: diniego.stato });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Il corpo della richiesta non è JSON." }, { status: 400 });
  }
  const b = body as Record<string, unknown>;
  if (typeof b.cartella !== "string" || b.cartella.trim() === "") {
    return NextResponse.json({ ok: false, error: "Serve la cartella da eliminare." }, { status: 400 });
  }
  const esito = await eliminaCartella({ cartella: b.cartella });
  if (esito.ok) return NextResponse.json(esito);
  const status =
    esito.motivo === "cartella-assente" ? 404 : esito.motivo === "illeggibile" ? 500 : 400;
  return NextResponse.json(esito, { status });
}
