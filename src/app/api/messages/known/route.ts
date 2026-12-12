import { NextResponse } from "next/server";
import { z } from "zod";
import { getMe } from "@/lib/auth";
import { all } from "@/lib/db.ts";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  const parsed = z.object({ ids: z.array(z.string().length(40)).max(5000) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  const ids = parsed.data.ids;
  if (!ids.length) return NextResponse.json({ known: [], untranscribed: [] });
  const rows = await all<{ id: string; kind: string; transcript: string | null }>(
    `SELECT id, kind, transcript FROM messages WHERE owner_id=? AND id IN (${ids.map(() => "?").join(",")})`,
    [me.id, ...ids],
  );
  return NextResponse.json({
    known: rows.map((r) => r.id),
    // Voice notes already imported that still have no transcript: the import screen offers to transcribe them.
    untranscribed: rows.filter((r) => r.kind === "voice" && r.transcript === null).map((r) => r.id),
  });
}
