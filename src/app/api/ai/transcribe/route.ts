import { NextResponse } from "next/server";
import { aiEnabled, NO_KEY_MESSAGE, transcribe } from "@/lib/ai/gemini";
import { getMe } from "@/lib/auth";
import { one, run } from "@/lib/db.ts";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
const MAX = 4 * 1024 * 1024;
const MIME: Record<string, string> = { opus: "audio/ogg", ogg: "audio/ogg", m4a: "audio/mp4", mp3: "audio/mpeg", aac: "audio/aac" };

export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  if (!aiEnabled()) return NextResponse.json({ error: NO_KEY_MESSAGE }, { status: 400 });
  const form = await req.formData();
  const file = form.get("file");
  const messageId = String(form.get("messageId") ?? "");
  if (!(file instanceof File) || !messageId) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: "That voice note is over 4 MB and was skipped." }, { status: 413 });
  const msg = await one<{ id: string }>("SELECT id FROM messages WHERE id=? AND owner_id=?", [messageId, me.id]);
  if (!msg) return NextResponse.json({ error: "Message not found." }, { status: 404 });
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "opus";
  try {
    const { result: text, model } = await transcribe(new Uint8Array(await file.arrayBuffer()), MIME[ext] ?? "audio/ogg");
    await run("UPDATE messages SET transcript=? WHERE id=? AND owner_id=?", [text, messageId, me.id]);
    return NextResponse.json({ ok: true, model });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Transcription failed." }, { status: 502 });
  }
}
