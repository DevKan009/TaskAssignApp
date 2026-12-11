import { NextResponse } from "next/server";
import { z } from "zod";
import { addDays } from "date-fns";
import { aiEnabled, extractFromLines, NO_KEY_MESSAGE } from "@/lib/ai/gemini";
import { getMe } from "@/lib/auth";
import { fmtDay, parseDay } from "@/lib/dates";
import { all, one, run } from "@/lib/db.ts";
import { todayIST } from "@/lib/ist.ts";
import { applyExtracted, loadCtx, titlesFor, type Applied } from "@/lib/suggestions.ts";
import type { Message } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 300;
const CHUNK = 600;

export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in again." }, { status: 401 });
  if (!aiEnabled()) return NextResponse.json({ error: NO_KEY_MESSAGE }, { status: 400 });
  const body = await req.json().catch(() => null);
  const callBody = z.object({ callId: z.string().min(6).max(80) }).safeParse(body);
  if (callBody.success) return extractFromCall(me.id, callBody.data.callId);
  const parsed = z.object({ range: z.enum(["since", "7", "30", "all"]) }).safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Bad request." }, { status: 400 });

  const today = todayIST();
  const metaKey = `last_scan:${me.id}`;
  let from = "";
  const { range } = parsed.data;
  if (range === "since") from = (await one<{ value: string }>("SELECT value FROM meta WHERE key=?", [metaKey]))?.value ?? "";
  else if (range !== "all") from = fmtDay(addDays(parseDay(today), -Number(range)));

  const rows = await all<Message>(
    from
      ? `SELECT * FROM messages WHERE owner_id=? AND ${range === "since" ? "at" : "date"} > ? ORDER BY at`
      : "SELECT * FROM messages WHERE owner_id=? ORDER BY at",
    from ? [me.id, range === "since" ? from : fmtDay(addDays(parseDay(from), -1))] : [me.id],
  );
  const usable = rows.filter((m) => m.kind === "text" || m.kind === "call" || (m.kind === "voice" && m.transcript));
  if (!usable.length) return NextResponse.json({ ...(await respond({ tasks: [], completions: [] }, new Set())), scanned: 0 });

  const lines = usable.map((m) => {
    const body = m.kind === "voice" ? `[voice note] ${m.transcript}` : (m.text ?? "");
    return `[${m.date} ${m.at.slice(11, 16)}] ${m.author ?? "Unknown"}: ${body.replace(/\n/g, " ")}`;
  });

  const found: Applied = { tasks: [], completions: [] };
  const models = new Set<string>();
  try {
    for (let i = 0; i < lines.length; i += CHUNK) {
      const ex = await extractFromLines(lines.slice(i, i + CHUNK), await loadCtx(me.id, today));
      models.add(ex.model);
      collect(found, await applyExtracted(me.id, ex.result, "whatsapp", today));
    }
  } catch (e) {
    return NextResponse.json({ error: errText(e, found), ...(await respond(found, models)) }, { status: 502 });
  }
  await run("INSERT INTO meta(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", [
    metaKey,
    rows[rows.length - 1].at,
  ]);
  return NextResponse.json({ ...(await respond(found, models)), scanned: usable.length });
}

/** Variant: scan one call's transcript. Lines look like "[mm:ss] Speaker: text". */
async function extractFromCall(ownerId: number, callId: string) {
  const call = await one<Message>("SELECT * FROM messages WHERE id=? AND owner_id=? AND kind='call'", [callId, ownerId]);
  if (!call?.transcript) return NextResponse.json({ error: "This call has no transcript yet." }, { status: 400 });
  const base = new Date(call.at.slice(0, 19) + "Z").getTime(); // IST wall time, treated as UTC for arithmetic
  const lines = call.transcript.split("\n").map((l) => {
    const m = l.match(/^\[(\d+):(\d{2})\]\s*(.*)$/);
    const sec = m ? Number(m[1]) * 60 + Number(m[2]) : 0;
    const t = new Date(base + sec * 1000).toISOString();
    return `[${t.slice(0, 10)} ${t.slice(11, 16)}] ${m ? m[3] : l}`;
  });
  const today = todayIST();
  const found: Applied = { tasks: [], completions: [] };
  const models = new Set<string>();
  try {
    for (let i = 0; i < lines.length; i += CHUNK) {
      const ex = await extractFromLines(lines.slice(i, i + CHUNK), await loadCtx(ownerId, call.date));
      models.add(ex.model);
      collect(found, await applyExtracted(ownerId, ex.result, "voice", call.date || today));
    }
  } catch (e) {
    return NextResponse.json({ error: errText(e, found), ...(await respond(found, models)) }, { status: 502 });
  }
  return NextResponse.json(await respond(found, models));
}

function collect(into: Applied, add: Applied) {
  into.tasks.push(...add.tasks);
  into.completions.push(...add.completions);
}

async function respond(found: Applied, models: Set<string>) {
  return { tasks: found.tasks, completions: found.completions, titles: await titlesFor(found.completions), models: { extracted: [...models].join(", ") || undefined } };
}

/** A later chunk can fail after earlier ones added tasks; say so instead of hiding them. */
function errText(e: unknown, found: Applied) {
  const msg = e instanceof Error ? e.message : "Could not extract tasks.";
  return found.tasks.length ? `${msg} ${found.tasks.length} tasks were added before it stopped.` : msg;
}
