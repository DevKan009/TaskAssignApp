// Browser + node safe. No DOM, no server-only imports. Used by the import UI and _spec/test-parse.mjs.
import { parseString } from "whatsapp-chat-parser";

export type Kind = "text" | "voice" | "media" | "call" | "system";
export type ParsedMessage = {
  id: string;
  at: string; // wall time in IST, e.g. 2026-09-18T15:16:00+05:30
  date: string; // YYYY-MM-DD
  author: string | null;
  text: string;
  kind: Kind;
  attachment: string | null;
};

const VOICE_EXT = /\.(opus|m4a|ogg|mp3|aac)$/i;
const CALL_RE = /missed (voice|video) call|voice call|video call/i;

const p2 = (n: number) => String(n).padStart(2, "0");

export async function sha1Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** "M/D/YY" (US) vs "D/M/YY": decide from the data; ambiguous means daysFirst: false. */
export function detectDaysFirst(text: string): boolean {
  let first = 0;
  let second = 0;
  for (const m of text.matchAll(/^\[?(\d{1,2})\/(\d{1,2})\/\d{2,4}/gm)) {
    if (Number(m[1]) > 12) first++;
    if (Number(m[2]) > 12) second++;
  }
  return first > 0 && second === 0;
}

export function classify(author: string | null, text: string, attachment: string | null): Kind {
  if (attachment) return VOICE_EXT.test(attachment) ? "voice" : "media";
  if (CALL_RE.test(text)) return "call";
  if (!author) return "system";
  return "text";
}

export async function parseChat(text: string, ownerId: number): Promise<ParsedMessage[]> {
  const parsed = parseString(text, { parseAttachments: true, daysFirst: detectDaysFirst(text) });
  const seen = new Map<string, number>();
  const out: ParsedMessage[] = [];
  for (const m of parsed) {
    const d = m.date;
    const date = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
    const at = `${date}T${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}+05:30`;
    const attachment = m.attachment?.fileName ?? null;
    let body = m.message.replace(/<This message was edited>/g, "").trim();
    if (attachment) body = body.replace(/^.*\(file attached\)\s*/, "").trim();
    const author = m.author ?? null;
    const key = `${ownerId}|${at}|${author ?? ""}|${body}`;
    const n = seen.get(key) ?? 0;
    seen.set(key, n + 1);
    out.push({
      id: await sha1Hex(`${key}|${n}`),
      at,
      date,
      author,
      text: body,
      kind: classify(author, body, attachment),
      attachment,
    });
  }
  return out;
}

export function chatNameFromFilename(filename: string): string {
  return filename
    .replace(/\.(txt|zip)$/i, "")
    .replace(/^WhatsApp Chat with /i, "")
    .trim();
}
