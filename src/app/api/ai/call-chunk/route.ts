import { NextResponse } from "next/server";
import { z } from "zod";
import { aiEnabled, NO_KEY_MESSAGE, transcribeCall } from "@/lib/ai/gemini";
import { STEP_SEC } from "@/lib/audio/wav";
import { getMe } from "@/lib/auth";
import { one, run } from "@/lib/db.ts";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
const MAX = 4 * 1024 * 1024;

const stamp = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  if (!aiEnabled()) return NextResponse.json({ error: NO_KEY_MESSAGE }, { status: 400 });
  const form = await req.formData();
  const wav = form.get("wav");
  const meta = z
    .object({
      callId: z.string().min(6).max(80),
      index: z.coerce.number().int().min(0),
      total: z.coerce.number().int().min(1),
      participants: z.string(),
      previousTail: z.string().default(""),
    })
    .safeParse(Object.fromEntries(form));
  if (!(wav instanceof File) || !meta.success) return NextResponse.json({ error: "Bad request." }, { status: 400 });
  if (wav.size > MAX) return NextResponse.json({ error: "That part of the recording is over 4 MB." }, { status: 413 });
  const m = meta.data;
  const call = await one<{ transcript: string | null }>("SELECT transcript FROM messages WHERE id=? AND owner_id=? AND kind='call'", [m.callId, me.id]);
  if (!call) return NextResponse.json({ error: "Call not found. Start again." }, { status: 404 });

  let participants: string[] = [];
  try {
    participants = z.array(z.string().max(80)).max(10).parse(JSON.parse(m.participants));
  } catch {}
  try {
    const { result: lines, model } = await transcribeCall(new Uint8Array(await wav.arrayBuffer()), {
      participants,
      previousTail: m.previousTail ? m.previousTail.split("\n").slice(-6) : [],
    });
    const out = lines
      .filter((l) => l.text?.trim())
      .map((l) => `[${stamp(Math.max(0, Number(l.offset_sec) || 0) + m.index * STEP_SEC)}] ${l.speaker || "Speaker"}: ${l.text.trim().replace(/\n/g, " ")}`);
    if (out.length) {
      const next = [call.transcript, ...out].filter(Boolean).join("\n");
      await run("UPDATE messages SET transcript=? WHERE id=? AND owner_id=?", [next, m.callId, me.id]);
    }
    return NextResponse.json({ ok: true, lines: out, model });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Transcription failed." }, { status: 502 });
  }
}
