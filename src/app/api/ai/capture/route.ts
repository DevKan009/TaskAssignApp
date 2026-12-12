import { NextResponse } from "next/server";
import { aiEnabled, extractFromLines, NO_KEY_MESSAGE, transcribe } from "@/lib/ai/gemini";
import { getMe } from "@/lib/auth";
import { isDay } from "@/lib/dates";
import { nowTimeIST, todayIST } from "@/lib/ist.ts";
import { applyExtracted, loadCtx, titlesFor } from "@/lib/suggestions.ts";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
const MAX = 4 * 1024 * 1024;

/** Typed text or a recording -> tasks, added straight away. Audio is transcribed first, then a text model finds the tasks. */
export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  if (!aiEnabled()) return NextResponse.json({ error: NO_KEY_MESSAGE }, { status: 400 });
  const form = await req.formData();
  const refRaw = String(form.get("date") ?? "");
  const ref = isDay(refRaw) ? refRaw : todayIST();
  let text = String(form.get("text") ?? "").trim();
  const audio = form.get("audio");
  const models: { transcribed?: string; extracted?: string } = {};
  let transcript: string | null = null;
  try {
    const isAudio = audio instanceof File && audio.size > 0;
    if (isAudio) {
      if (audio.size > MAX) return NextResponse.json({ error: "That recording is over 4 MB. Record a shorter one." }, { status: 413 });
      const mime = String(form.get("mime") || audio.type || "audio/webm");
      const t = await transcribe(new Uint8Array(await audio.arrayBuffer()), mime, true);
      models.transcribed = t.model;
      text = transcript = t.result;
      if (!text) return NextResponse.json({ tasks: [], completions: [], titles: {}, models, transcript: "" });
    }
    if (!text) return NextResponse.json({ error: "Type or record what you were told first." }, { status: 400 });
    // Stamp with the real time of day so two captures on one day are never mistaken for the same message.
    const stamp = nowTimeIST();
    const lines = text.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => `[${ref} ${stamp}] ${l}`);
    const ex = await extractFromLines(lines, await loadCtx(me.id, ref));
    models.extracted = ex.model;
    const { tasks, completions } = await applyExtracted(me.id, ex.result, isAudio ? "voice" : "text", ref, { capture: true });
    return NextResponse.json({ tasks, completions, titles: await titlesFor(completions), models, transcript });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not extract tasks.", models, transcript }, { status: 502 });
  }
}
