"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AUTH_COOKIE, COOKIE_MAX_AGE, WHO_COOKIE, authToken, getPasscode } from "./authhash";
import { requireMe, isAuthed } from "./auth";
import { run } from "./db.ts";
import { nowISO, todayIST } from "./ist.ts";
import { getPerson } from "./queries.ts";

export type Result = { ok: true } | { error: string };

const cookieOpts = {
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  maxAge: COOKIE_MAX_AGE,
  secure: !!process.env.VERCEL,
};

function refresh() {
  revalidatePath("/", "layout");
}

function fail(e: unknown): Result {
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? "Check the form and try again." };
  return { error: e instanceof Error ? e.message : "Something went wrong. Try again." };
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.");
const optDay = z.preprocess((v) => (v === "" || v == null ? null : v), day.nullable());
const optText = z.preprocess((v) => (v == null || (typeof v === "string" && v.trim() === "") ? null : v), z.string().trim().max(4000).nullable());
const id = z.coerce.number().int().positive();
const optId = z.preprocess((v) => (v == null || v === "" ? null : v), id.nullable());

// ---------- auth ----------
export async function loginAction(formData: FormData) {
  const passcode = String(formData.get("passcode") ?? "");
  if (passcode !== getPasscode()) redirect("/login?error=1");
  const jar = await cookies();
  jar.set(AUTH_COOKIE, await authToken(passcode), cookieOpts);
  redirect("/login");
}

export async function selectPersonAction(formData: FormData) {
  if (!(await isAuthed())) redirect("/login");
  const pid = id.parse(formData.get("person"));
  if (!(await getPerson(pid))) redirect("/login");
  const jar = await cookies();
  jar.set(WHO_COOKIE, String(pid), cookieOpts);
  redirect("/");
}

export async function switchPersonAction() {
  const jar = await cookies();
  jar.delete(WHO_COOKIE);
  redirect("/login");
}

// ---------- tasks ----------
const createSchema = z.object({
  title: z.string().trim().min(1, "Enter a title for the task.").max(200),
  notes: optText,
  assignee_id: optId,
  due_date: optDay,
});

export async function createTaskAction(formData: FormData): Promise<Result> {
  try {
    const me = await requireMe();
    const v = createSchema.parse(Object.fromEntries(formData));
    const now = nowISO();
    await run(
      `INSERT INTO tasks(title, notes, assignee_id, created_by, due_date, status, given_on, source, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'open', ?, 'manual', ?, ?)`,
      [v.title, v.notes, v.assignee_id ?? me.id, me.id, v.due_date, todayIST(), now, now],
    );
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function updateTaskAction(formData: FormData): Promise<Result> {
  try {
    await requireMe();
    const v = createSchema.extend({ id }).parse(Object.fromEntries(formData));
    await run("UPDATE tasks SET title=?, notes=?, assignee_id=COALESCE(?, assignee_id), due_date=?, updated_at=? WHERE id=?", [
      v.title,
      v.notes,
      v.assignee_id,
      v.due_date,
      nowISO(),
      v.id,
    ]);
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function toggleTaskAction(taskId: number, done: boolean): Promise<Result> {
  try {
    const me = await requireMe();
    const tid = id.parse(taskId);
    const now = nowISO();
    if (done) await run("UPDATE tasks SET status='done', done_at=?, done_by=?, updated_at=? WHERE id=?", [now, me.id, now, tid]);
    else await run("UPDATE tasks SET status='open', done_at=NULL, done_by=NULL, updated_at=? WHERE id=?", [now, tid]);
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteTaskAction(taskId: number): Promise<Result> {
  try {
    await requireMe();
    await run("DELETE FROM tasks WHERE id=?", [id.parse(taskId)]);
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ---------- absence ----------
export async function setAbsentAction(personId: number, date: string, absent: boolean): Promise<Result> {
  try {
    const me = await requireMe();
    const pid = id.parse(personId);
    const d = day.parse(date);
    if (me.role !== "employer" && me.id !== pid) throw new Error("You can only mark your own absence.");
    if (absent) await run("INSERT OR IGNORE INTO absences(person_id, date, created_at) VALUES (?, ?, ?)", [pid, d, nowISO()]);
    else await run("DELETE FROM absences WHERE person_id=? AND date=?", [pid, d]);
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ---------- settings ----------
export async function addPersonAction(formData: FormData): Promise<Result> {
  try {
    await requireMe();
    const v = z
      .object({ name: z.string().trim().min(1, "Enter a name.").max(80), role: z.enum(["employer", "employee"]) })
      .parse(Object.fromEntries(formData));
    await run("INSERT INTO people(name, role, created_at) VALUES (?, ?, ?)", [v.name, v.role, nowISO()]);
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function addHolidayAction(formData: FormData): Promise<Result> {
  try {
    await requireMe();
    const v = z
      .object({ date: day, name: z.string().trim().min(1, "Enter a name for the holiday.").max(120) })
      .parse(Object.fromEntries(formData));
    await run("INSERT INTO holidays(date, name, kind) VALUES (?, ?, 'company')", [v.date, v.name]);
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteHolidayAction(holidayId: number): Promise<Result> {
  try {
    await requireMe();
    await run("DELETE FROM holidays WHERE id=? AND kind='company'", [id.parse(holidayId)]);
    refresh();
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

