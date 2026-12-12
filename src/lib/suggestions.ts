import { all, run } from "./db.ts";
import { nowISO, toISTDate } from "./ist.ts";
import { listPeople } from "./queries.ts";
import type { ExtractCtx, Extracted } from "./ai/gemini";
import type { Person, Suggestion, Task } from "./types";

/** "2026-12-10 14:30" or a date or an ISO string -> ISO with +05:30. */
export function normAt(s: string | null | undefined, fallbackDate: string): string {
  const v = (s ?? "").trim();
  const m = v.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})/);
  if (m && !/[zZ]|[+-]\d{2}:\d{2}$/.test(v)) return `${m[1]}T${m[2]}:${m[3]}:00+05:30`;
  if (m) return v;
  // Day-first "10/12/2026 14:30" or "10-12-2026": everything here is IST, so read it the Indian way.
  const dm = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ T,]+(\d{1,2}):(\d{2})\s*([ap]m)?)?/i);
  if (dm) {
    const pm = dm[6]?.toLowerCase();
    const [day, month] = [Number(dm[1]), Number(dm[2])];
    let hh = Number(dm[4] ?? 12);
    if (pm) hh = (hh % 12) + (pm === "pm" ? 12 : 0);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && hh <= 23 && Number(dm[5] ?? 0) <= 59) {
      const p = (n: string | number) => String(n).padStart(2, "0");
      return `${dm[3]}-${p(month)}-${p(day)}T${p(hh)}:${dm[5] ?? "00"}:00+05:30`;
    }
  }
  const d = v.match(/^\d{4}-\d{2}-\d{2}$/);
  return `${d ? d[0] : fallbackDate}T12:00:00+05:30`;
}

/** Case-insensitive first-name match. */
export function matchPerson(name: string | null | undefined, people: Person[]): Person | undefined {
  const n = (name ?? "").trim().toLowerCase();
  if (!n) return undefined;
  const first = n.split(/\s+/)[0];
  return people.find((p) => p.name.toLowerCase().split(/\s+/)[0] === first) ?? people.find((p) => n.startsWith(p.name.toLowerCase()));
}

export async function loadCtx(ownerId: number, referenceDate: string): Promise<ExtractCtx> {
  const people = await listPeople();
  const open = await all<Task>("SELECT * FROM tasks WHERE status='open' ORDER BY id");
  // Everything proposed or added in the last 60 days, kept or not, so a rescan does not bring back reworded copies.
  const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const pending = await all<Suggestion>(
    "SELECT * FROM suggestions WHERE owner_id=? AND action='create' AND created_at >= ? ORDER BY id DESC LIMIT 150",
    [ownerId, since],
  );
  const done = await all<{ title: string }>("SELECT title FROM tasks WHERE status='done' ORDER BY done_at DESC LIMIT 80");
  const nameOf = new Map(people.map((p) => [p.id, p.name]));
  return {
    people: people.map((p) => ({ name: p.name, role: p.role })),
    openTasks: open.map((t) => ({ id: t.id, title: t.title, assignee: t.assignee_id ? (nameOf.get(t.assignee_id) ?? null) : null, due: t.due_date })),
    doneTitles: done.map((t) => t.title),
    pending: pending.map((s) => ({ title: s.title, assignee_name: s.assignee_name, due_date: s.due_date })),
    referenceDate,
  };
}

const STOP = new Set(["the", "a", "an", "to", "for", "of", "and", "by", "on", "in", "with", "from", "send", "make"]);
const words = (t: string) => new Set(t.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w)));
/** Reworded copies of one title: at least half of the shorter title's words, and at least two of them, are shared. */
export function similar(a: string, b: string): boolean {
  const [x, y] = [words(a), words(b)];
  const small = x.size <= y.size ? x : y;
  const big = small === x ? y : x;
  if (!small.size) return false;
  let shared = 0;
  small.forEach((w) => big.has(w) && shared++);
  return shared >= Math.min(2, small.size) && shared / small.size >= 0.5;
}

export type TaskInput = {
  title: string;
  notes: string | null;
  assignee_name: string | null;
  assignee_id?: number;
  due_date: string | null;
  evidence_at: string | null;
  source: string | null;
};

/** Insert one task. Shared by auto-add and by accepting a suggestion by hand. */
export async function insertTask(creatorId: number, t: TaskInput): Promise<number> {
  const now = nowISO();
  const people = await listPeople();
  const assignee = t.assignee_id ?? matchPerson(t.assignee_name, people)?.id ?? creatorId;
  const source = t.source === "voice" || t.source === "text" || t.source === "call" ? t.source : "whatsapp";
  const rs = await run(
    `INSERT INTO tasks(title, notes, assignee_id, created_by, due_date, status, given_on, source, source_ref, created_at, updated_at)
     VALUES (?,?,?,?,?,'open',?,?,?,?,?)`,
    [t.title || "Untitled task", t.notes, assignee, creatorId, t.due_date, toISTDate(t.evidence_at ?? now), source, t.evidence_at, now, now],
  );
  return Number(rs.lastInsertRowid);
}

export type Applied = { tasks: Task[]; completions: Suggestion[] };

/**
 * New tasks are added straight away (the suggestion row stays as an "accepted" ledger entry so a
 * rescan never re-adds them). Completions stay as suggestions to review, since they turn days green.
 */
export async function applyExtracted(
  ownerId: number,
  ex: Extracted,
  source: "whatsapp" | "voice" | "text" | "call",
  fallbackDate: string,
  opts: { capture?: boolean } = {},
): Promise<Applied> {
  const tasks = await all<Task>("SELECT id, title, status FROM tasks");
  const seen = await all<Suggestion>("SELECT * FROM suggestions WHERE owner_id=?", [ownerId]);
  // Only a task that is still open blocks the same title. A finished or removed one can be asked for again
  // ("Post Instagram reel" every week); rescans are caught below by the message they came from.
  const titles = new Set(tasks.filter((t) => t.status === "open").map((t) => t.title.trim().toLowerCase()));
  const completing = new Set(seen.filter((s) => s.action === "complete" && s.status !== "dismissed").map((s) => s.task_id));
  const openIds = new Set(tasks.filter((t) => t.status === "open").map((t) => t.id));
  const now = nowISO();
  const taskIds: number[] = [];
  const sugIds: number[] = [];

  // Chat and call scans can run over the same messages again, so an earlier task from the same message blocks a
  // repeat. A typed or recorded capture is never rescanned: it is always new.
  const earlier = opts.capture ? [] : seen.filter((s) => s.action === "create" && s.evidence_at);
  for (const c of ex.create) {
    const title = (c.title ?? "").trim().slice(0, 200);
    if (!title || titles.has(title.toLowerCase())) continue;
    const due = /^\d{4}-\d{2}-\d{2}$/.test(c.due_date ?? "") ? c.due_date : null;
    const at = normAt(c.evidence_at, fallbackDate);
    // Same message, same or reworded title: this one was added or proposed before.
    const lower = title.toLowerCase();
    // No usable time from the model means "same message" cannot be told by the minute, so compare titles alone.
    const timed = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(c.evidence_at ?? "");
    if (earlier.some((s) => (!timed || s.evidence_at!.slice(0, 16) === at.slice(0, 16)) && ((s.title ?? "").trim().toLowerCase() === lower || similar(s.title ?? "", title)))) continue;
    titles.add(title.toLowerCase());
    const taskId = await insertTask(ownerId, { title, notes: c.notes || null, assignee_name: c.assignee_name || null, due_date: due, evidence_at: at, source });
    await run(
      `INSERT INTO suggestions(owner_id, action, title, notes, assignee_name, due_date, task_id, evidence, evidence_at, source, status, created_at)
       VALUES (?, 'create', ?, ?, ?, ?, ?, ?, ?, ?, 'accepted', ?)`,
      [ownerId, title, c.notes || null, c.assignee_name || null, due, taskId, c.evidence || null, at, source, now],
    );
    taskIds.push(taskId);
  }
  for (const c of ex.complete) {
    if (!openIds.has(c.task_id) || completing.has(c.task_id)) continue;
    completing.add(c.task_id);
    const rs = await run(
      `INSERT INTO suggestions(owner_id, action, task_id, evidence, evidence_at, source, status, created_at)
       VALUES (?, 'complete', ?, ?, ?, ?, 'pending', ?)`,
      [ownerId, c.task_id, c.evidence || null, normAt(c.evidence_at, fallbackDate), source, now],
    );
    sugIds.push(Number(rs.lastInsertRowid));
  }
  const inList = (ids: number[]) => ids.map(() => "?").join(",");
  return {
    tasks: taskIds.length ? await all<Task>(`SELECT * FROM tasks WHERE id IN (${inList(taskIds)}) ORDER BY id`, taskIds) : [],
    completions: sugIds.length ? await all<Suggestion>(`SELECT * FROM suggestions WHERE id IN (${inList(sugIds)}) ORDER BY id`, sugIds) : [],
  };
}

/** Titles of the tasks that completion suggestions point at. */
export async function titlesFor(list: Suggestion[]): Promise<Record<number, string>> {
  const ids = list.filter((s) => s.action === "complete" && s.task_id).map((s) => s.task_id as number);
  if (!ids.length) return {};
  const rows = await all<{ id: number; title: string }>(`SELECT id, title FROM tasks WHERE id IN (${ids.map(() => "?").join(",")})`, ids);
  return Object.fromEntries(rows.map((r) => [r.id, r.title]));
}
