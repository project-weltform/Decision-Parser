// Archiviare un caso: spostarlo in cases/superati/, fuori dal catalogo.
//
// L'archivio non è una cancellazione — il file, il suo storico e le sue
// obiezioni restano, con l'id d'archivio — e l'esito dice dove si trova, così
// il caso si può recuperare.
//
// Se il client manda l'impronta del file che ha letto, l'archiviazione si
// rifiuta quando il disco è cambiato dopo la lettura: è lo stesso controllo di
// concorrenza del salvataggio.

import { NextResponse } from "next/server";
import { ammesso } from "../../../../lib/api";
import { archiviaCaso } from "../../../../lib/casi";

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
  if (typeof b.id !== "string") {
    return NextResponse.json({ ok: false, error: "Serve «id»: il caso da archiviare." }, { status: 400 });
  }
  const esito = await archiviaCaso({
    id: b.id,
    improntaAttesa: typeof b.improntaAttesa === "string" ? b.improntaAttesa : undefined,
  });
  if (esito.ok) return NextResponse.json(esito);
  const status =
    esito.motivo === "conflitto"
      ? 409
      : esito.motivo === "caso-assente"
        ? 404
        : esito.motivo === "illeggibile"
          ? 500
          : 400;
  return NextResponse.json(esito, { status });
}
