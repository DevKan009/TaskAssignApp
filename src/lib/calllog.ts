// Phone call-log CSV parsing. Pure, no DOM. Used by the /log import and _spec/test-calllog.mjs.
export type Direction = "incoming" | "outgoing" | "missed" | "rejected";
export type CallRow = { date: string; time: string; direction: Direction; durationSec: number; name: string; number: string };
export type CallLog = { rows: CallRow[]; columns: Record<string, string | null>; skipped: number };

/** Split CSV text into rows of fields. Handles quotes, escaped quotes and CRLF. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let q = false;
  const src = text.replace(/^﻿/, "");
  const delim = (src.split("\n", 1)[0].match(/;/g)?.length ?? 0) > (src.split("\n", 1)[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else q = false;
      } else field += c;
    } else if (c === '"') q = true;
    else if (c === delim) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((f) => f.trim() !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some((f) => f.trim() !== "")) rows.push(row);
  return rows;
}

const p2 = (n: number | string) => String(n).padStart(2, "0");

export function parseDirection(v: string): Direction | null {
  const s = v.trim().toLowerCase();
  if (!s) return null;
  if (/^(i|in|incoming|received|inbound)$/.test(s)) return "incoming";
  if (/^(o|out|outgoing|dialed|dialled|outbound)$/.test(s)) return "outgoing";
  if (/^(m|missed|not answered|no answer)$/.test(s)) return "missed";
  if (/^(r|rejected|declined|blocked)$/.test(s)) return "rejected";
  if (/missed/.test(s)) return "missed";
  if (/incoming/.test(s)) return "incoming";
  if (/outgoing/.test(s)) return "outgoing";
  if (/reject/.test(s)) return "rejected";
  return null;
}

/** seconds ("185"), mm:ss ("3:05") or h:mm:ss ("1:02:03"). */
export function parseDuration(v: string): number {
  const s = v.trim();
  if (!s) return 0;
  if (s.includes(":")) {
    const parts = s.split(":").map(Number);
    if (parts.some((n) => Number.isNaN(n))) return 0;
    return parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
  }
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

/** Returns { date: YYYY-MM-DD, time: HH:mm } in IST wall time, or null. monthFirst for ambiguous a/b/yyyy. */
export function parseWhen(dateStr: string, timeStr: string, monthFirst: boolean): { date: string; time: string } | null {
  const d = dateStr.trim();
  let t = timeStr.trim();
  if (/^\d{13}$/.test(d) || /^\d{10}$/.test(d)) {
    const ms = d.length === 13 ? Number(d) : Number(d) * 1000;
    const x = new Date(ms + 5.5 * 3600 * 1000);
    return { date: `${x.getUTCFullYear()}-${p2(x.getUTCMonth() + 1)}-${p2(x.getUTCDate())}`, time: `${p2(x.getUTCHours())}:${p2(x.getUTCMinutes())}` };
  }
  let m = d.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](.+))?$/);
  let y: string, mo: string, da: string;
  if (m) {
    [, y, mo, da] = m;
    if (m[4] && !t) t = m[4];
  } else {
    m = d.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:[ ,T]+(.+))?$/);
    if (!m) return null;
    const [, a, b, yy] = m;
    y = yy.length === 2 ? "20" + yy : yy;
    [mo, da] = monthFirst ? [a, b] : [b, a];
    if (m[4] && !t) t = m[4];
  }
  const tm = t.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]m)?/i);
  let h = 0;
  let min = 0;
  if (tm) {
    h = Number(tm[1]);
    min = Number(tm[2]);
    if (tm[3]) h = (h % 12) + (tm[3].toLowerCase() === "pm" ? 12 : 0);
  }
  if (Number(mo) < 1 || Number(mo) > 12 || Number(da) < 1 || Number(da) > 31) return null;
  return { date: `${y}-${p2(mo)}-${p2(da)}`, time: `${p2(h)}:${p2(min)}` };
}

const find = (header: string[], names: RegExp) => header.findIndex((h) => names.test(h.trim().toLowerCase()));

export function parseCallLog(text: string): CallLog {
  const table = parseCsv(text);
  if (table.length < 2) return { rows: [], columns: {}, skipped: 0 };
  const header = table[0];
  const iDate = find(header, /^(date|datetime|date ?time|date & time|timestamp|call date|call time)$/);
  const iTime = iDate >= 0 ? find(header, /^(time|call time)$/) : -1;
  const iDir = find(header, /^(type|direction|call type|call direction)$/);
  const iDur = find(header, /^(duration|duration \(s(ec)?\)|call duration|duration ?\(?sec(onds)?\)?)$/);
  const iName = find(header, /^(name|contact|contact name|cached name)$/);
  const iNum = find(header, /^(number|phone|phone number|mobile|contact number)$/);
  const columns = {
    date: iDate >= 0 ? header[iDate] : null,
    time: iTime >= 0 && iTime !== iDate ? header[iTime] : null,
    direction: iDir >= 0 ? header[iDir] : null,
    duration: iDur >= 0 ? header[iDur] : null,
    name: iName >= 0 ? header[iName] : null,
    number: iNum >= 0 ? header[iNum] : null,
  };
  if (iDate < 0 || iDir < 0) return { rows: [], columns, skipped: table.length - 1 };

  const body = table.slice(1);
  // ambiguous a/b/yyyy: month-first only if some second number is > 12 and no first number is
  let first = 0;
  let second = 0;
  for (const r of body) {
    const m = (r[iDate] ?? "").trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-]\d{2,4}/);
    if (m) {
      if (Number(m[1]) > 12) first++;
      if (Number(m[2]) > 12) second++;
    }
  }
  const monthFirst = second > 0 && first === 0;

  const rows: CallRow[] = [];
  let skipped = 0;
  for (const r of body) {
    const when = parseWhen(r[iDate] ?? "", iTime >= 0 && iTime !== iDate ? (r[iTime] ?? "") : "", monthFirst);
    const direction = parseDirection(r[iDir] ?? "");
    if (!when || !direction) {
      skipped++;
      continue;
    }
    rows.push({
      ...when,
      direction,
      durationSec: iDur >= 0 ? parseDuration(r[iDur] ?? "") : 0,
      name: iName >= 0 ? (r[iName] ?? "").trim() : "",
      number: iNum >= 0 ? (r[iNum] ?? "").trim() : "",
    });
  }
  return { rows, columns, skipped };
}

export function callText(direction: Direction, durationSec: number): string {
  if (direction === "missed") return "Missed call";
  if (direction === "rejected") return "Rejected call";
  const label = direction === "incoming" ? "Incoming call" : "Outgoing call";
  return durationSec > 0 ? `${label}, ${Math.max(1, Math.round(durationSec / 60))} min` : label;
}
