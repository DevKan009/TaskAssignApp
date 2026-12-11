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
  const pending = await all<Suggestion>("SELECT * FROM suggestions WHERE owner_id=? AND status='pending'", [ownerId]);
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
  const source = t.source === "voice" || t.source === "text" ? t.source : "whatsapp";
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
  source: "whatsapp" | "voice" | "text",
  fallbackDate: string,
): Promise<Applied> {
  const tasks = await all<Task>("SELECT id, title, status FROM tasks");
  const seen = await all<Suggestion>("SELECT * FROM suggestions WHERE owner_id=?", [ownerId]);
  const titles = new Set([...tasks.map((t) => t.title), ...seen.filter((s) => s.action === "create").map((s) => s.title ?? "")].map((t) => t.trim().toLowerCase()));
  const completing = new Set(seen.filter((s) => s.action === "complete" && s.status !== "dismissed").map((s) => s.task_id));
  const openIds = new Set(tasks.filter((t) => t.status === "open").map((t) => t.id));
  const now = nowISO();
  const taskIds: number[] = [];
  const sugIds: number[] = [];

  for (const c of ex.create) {
    const title = (c.title ?? "").trim().slice(0, 200);
    if (!title || titles.has(title.toLowerCase())) continue;
    titles.add(title.toLowerCase());
    const due = /^\d{4}-\d{2}-\d{2}$/.test(c.due_date ?? "") ? c.due_date : null;
    const at = normAt(c.evidence_at, fallbackDate);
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
