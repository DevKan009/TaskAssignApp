"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireMe } from "./auth";
import { all, getDb, one, run } from "./db.ts";
import { nowISO } from "./ist.ts";
import { listPeople } from "./queries.ts";
import { insertTask } from "./suggestions.ts";
import type { Result } from "./actions";
import type { Person, Suggestion } from "./types";

const refresh = () => revalidatePath("/", "layout");
const fail = (e: unknown): { error: string } =>
  e instanceof z.ZodError ? { error: e.issues[0]?.message ?? "Check the form and try again." } : { error: e instanceof Error ? e.message : "Something went wrong. Try again." };

// ---------- import ----------
const msgSchema = z.object({
  id: z.string().length(40),
  at: z.string().min(10).max(40),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  author: z.string().max(200).nullable(),
  text: z.string().max(20000),
  kind: z.enum(["text", "voice", "media", "call", "system"]),
  attachment: z.string().max(300).nullable(),
});

export async function startImportAction(meta: {
  filename: string;
  chat_name: string;
  first_at: string;
  last_at: string;
}): Promise<{ importId: number } | { error: string }> {
  try {
    const me = await requireMe();
    const v = z.object({ filename: z.string().max(300), chat_name: z.string().max(300), first_at: z.string(), last_at: z.string() }).parse(meta);
    const rs = await run(
      "INSERT INTO imports(owner_id, filename, chat_name, first_at, last_at, added, created_at) VALUES (?,?,?,?,?,0,?)",
      [me.id, v.filename, v.chat_name, v.first_at, v.last_at, nowISO()],
    );
    return { importId: Number(rs.lastInsertRowid) };
  } catch (e) {
    return fail(e);
  }
}

export async function importBatchAction(importId: number, messages: unknown): Promise<{ added: number } | { error: string }> {
  try {
    const me = await requireMe();
    const msgs = z.array(msgSchema).max(500).parse(messages);
    const imp = await one<{ id: number }>("SELECT id FROM imports WHERE id=? AND owner_id=?", [importId, me.id]);
    if (!imp) throw new Error("Import not found. Start the import again.");
    const db = await getDb();
    const results = await db.batch(
      msgs.map((m) => ({
        sql: "INSERT OR IGNORE INTO messages(id, owner_id, at, date, author, text, kind, attachment, import_id) VALUES (?,?,?,?,?,?,?,?,?)",
        args: [m.id, me.id, m.at, m.date, m.author, m.text, m.kind, m.attachment, importId],
      })),
      "write",
    );
    const added = results.reduce((n, r) => n + r.rowsAffected, 0);
    await run("UPDATE imports SET added = added + ? WHERE id = ?", [added, importId]);
    refresh();
    return { added };
  } catch (e) {
    return fail(e);
  }
}

// ---------- log a call ----------
export async function logCallAction(formData: FormData): Promise<Result> {
  try {
    const me = await requireMe();
    const v = z
      .object({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        time: z.string().regex(/^\d{2}:\d{2}$/, "Enter the time of the call."),
        duration: z.preprocess((x) => (x === "" ? undefined : x), z.coerce.number().int().min(0).max(1440).optional()),
        person_id: z.coerce.number().int().positive(),
        note: z.string().trim().max(2000).optional(),
      })
      .parse(Object.fromEntries(formData));
    const person = (await listPeople()).find((p) => p.id === v.person_id);
    if (!person) throw new Error("Pick who the call was with.");
    const text = [v.duration ? `Call, ${v.duration} min` : "Call", v.note].filter(Boolean).join(". ");
    await run(
      "INSERT INTO messages(id, owner_id, at, date, author, text, kind) VALUES (?,?,?,?,?,?, 'call')",
      [`call-${randomUUID()}`, me.id, `${v.date}T${v.time}:00+05:30`, v.date, person.name, text],
    );
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ---------- suggestions ----------
async function acceptOne(me: Person, s: Suggestion, over?: { title?: string; notes?: string | null; assignee_id?: number; due_date?: string | null }) {
  const now = nowISO();
  if (s.action === "complete") {
    if (s.task_id) {
      await run("UPDATE tasks SET status='done', done_at=?, done_by=?, updated_at=? WHERE id=? AND status='open'", [
        s.evidence_at ?? now,
        me.id,
        now,
        s.task_id,
      ]);
    }
  } else {
    const taskId = await insertTask(me.id, {
      title: over?.title ?? s.title ?? "Untitled task",
      notes: over?.notes !== undefined ? over.notes : s.notes,
      assignee_name: s.assignee_name,
      assignee_id: over?.assignee_id,
      due_date: over?.due_date !== undefined ? over.due_date : s.due_date,
      evidence_at: s.evidence_at,
      source: s.source,
    });
    await run("UPDATE suggestions SET task_id=? WHERE id=?", [taskId, s.id]);
  }
  await run("UPDATE suggestions SET status='accepted' WHERE id=?", [s.id]);
}

const pendingOf = (me: Person, id: number) =>
  one<Suggestion>("SELECT * FROM suggestions WHERE id=? AND owner_id=? AND status='pending'", [id, me.id]);

export async function acceptSuggestionAction(formData: FormData): Promise<Result> {
  try {
    const me = await requireMe();
    const id = z.coerce.number().int().positive().parse(formData.get("id"));
    const s = await pendingOf(me, id);
    if (!s) throw new Error("That suggestion is already handled.");
    let over;
    if (formData.has("title")) {
      const v = z
        .object({
          title: z.string().trim().min(1, "Enter a title for the task.").max(200),
          notes: z.string().trim().max(4000),
          assignee_id: z.coerce.number().int().positive(),
          due_date: z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/),
        })
        .parse(Object.fromEntries(formData));
      over = { title: v.title, notes: v.notes || null, assignee_id: v.assignee_id, due_date: v.due_date || null };
    }
    await acceptOne(me, s, over);
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function dismissSuggestionAction(id: number): Promise<Result> {
  try {
    const me = await requireMe();
    await run("UPDATE suggestions SET status='dismissed' WHERE id=? AND owner_id=? AND status='pending'", [z.number().int().parse(id), me.id]);
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function bulkSuggestionsAction(mode: "accept" | "dismiss"): Promise<Result> {
  try {
    const me = await requireMe();
    const all_ = await all<Suggestion>("SELECT * FROM suggestions WHERE owner_id=? AND status='pending' ORDER BY id", [me.id]);
    for (const s of all_) {
      if (mode === "accept") await acceptOne(me, s);
      else await run("UPDATE suggestions SET status='dismissed' WHERE id=?", [s.id]);
    }
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ---------- v3: calls ----------
export async function createCallRecordingAction(input: unknown): Promise<{ id: string } | { error: string }> {
  try {
    const me = await requireMe();
    const v = z
      .object({
        id: z.string().regex(/^call-[0-9a-f-]{36}$/),
        at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+05:30$/),
        author: z.string().max(200),
        minutes: z.number().int().min(0).max(100),
        filename: z.string().max(300).nullable(),
      })
      .parse(input);
    await run(
      "INSERT INTO messages(id, owner_id, at, date, author, text, kind, attachment, transcript) VALUES (?,?,?,?,?,?, 'call', ?, '')",
      [v.id, me.id, v.at, v.at.slice(0, 10), v.author, `Call recording, ${v.minutes} min`, v.filename],
    );
    refresh();
    return { id: v.id };
  } catch (e) {
    return fail(e);
  }
}

export async function discardCallAction(id: string): Promise<Result> {
  try {
    const me = await requireMe();
    await run("DELETE FROM messages WHERE id=? AND owner_id=? AND kind='call' AND id LIKE 'call-%'", [z.string().parse(id), me.id]);
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const callRow = z.object({
  id: z.string().length(40),
  at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\+05:30$/),
  author: z.string().max(200),
  text: z.string().max(200),
});

export async function importCallLogAction(rows: unknown): Promise<{ added: number } | { error: string }> {
  try {
    const me = await requireMe();
    const list = z.array(callRow).max(500).parse(rows);
    const db = await getDb();
    const rs = await db.batch(
      list.map((r) => ({
        sql: "INSERT OR IGNORE INTO messages(id, owner_id, at, date, author, text, kind) VALUES (?,?,?,?,?,?, 'call')",
        args: [r.id, me.id, r.at, r.at.slice(0, 10), r.author, r.text],
      })),
      "write",
    );
    refresh();
    return { added: rs.reduce((n, r) => n + r.rowsAffected, 0) };
  } catch (e) {
    return fail(e);
  }
}
