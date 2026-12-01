import { NextResponse } from "next/server";
import { addObjection, listObjections } from "../../../lib/store";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const caseId = url.searchParams.get("caseId") ?? undefined;
  try {
    const items = await listObjections(caseId);
    return NextResponse.json({ ok: true, items });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "errore di lettura" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Il corpo della richiesta non è JSON." }, { status: 400 });
  }
  const b = body as Record<string, unknown>;
  try {
    const created = await addObjection({
      caseId: String(b.caseId ?? ""),
      author: String(b.author ?? ""),
      targetId: String(b.targetId ?? ""),
      code: b.code === null || b.code === undefined ? null : String(b.code),
      text: String(b.text ?? ""),
    });
    return NextResponse.json({ ok: true, objection: created }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "obiezione non registrata" },
      { status: 400 }
    );
  }
}
