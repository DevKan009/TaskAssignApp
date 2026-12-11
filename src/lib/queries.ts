import { all, one } from "./db.ts";
import type { Absence, Holiday, Message, Person, Suggestion, Task } from "./types";

export const listPeople = () => all<Person>("SELECT * FROM people ORDER BY id");
export const getPerson = (id: number) => one<Person>("SELECT * FROM people WHERE id = ?", [id]);
export const listHolidays = () => all<Holiday>("SELECT * FROM holidays ORDER BY date");
export const listAbsences = () => all<Absence>("SELECT * FROM absences ORDER BY date");

/** ids = null means everyone. */
export function listTasks(ids: number[] | null) {
  if (ids === null) return all<Task>("SELECT * FROM tasks ORDER BY id");
  if (ids.length === 0) return Promise.resolve([] as Task[]);
  return all<Task>(`SELECT * FROM tasks WHERE assignee_id IN (${ids.map(() => "?").join(",")}) ORDER BY id`, ids);
}

/** The ?who= filter: "all" or a person id. Defaults per role. */
export function resolveWho(raw: string | undefined, me: Person, people: Person[]): { value: string; ids: number[] | null } {
  const v = raw ?? (me.role === "employer" ? "all" : String(me.id));
  if (v === "all") return { value: "all", ids: null };
  const id = Number(v);
  if (people.some((p) => p.id === id)) return { value: String(id), ids: [id] };
  return { value: "all", ids: null };
}

export const listPendingSuggestions = (ownerId: number) =>
  all<Suggestion>("SELECT * FROM suggestions WHERE owner_id=? AND status='pending' ORDER BY id", [ownerId]);

/** Tasks the AI added from this person's chats, notes and calls, newest first. */
export const listRecentlyAdded = (ownerId: number, days: number) =>
  all<Task>(
    `SELECT t.* FROM tasks t JOIN suggestions s ON s.task_id = t.id AND s.action = 'create'
     WHERE s.owner_id = ? AND s.created_at >= ? ORDER BY s.id DESC LIMIT 40`,
    [ownerId, new Date(Date.now() - days * 86_400_000).toISOString()],
  );

/** Messages are only ever read for their owner. */
export const listMessages = (ownerId: number, from: string, to: string) =>
  all<Message>("SELECT * FROM messages WHERE owner_id=? AND date BETWEEN ? AND ? ORDER BY at, rowid", [ownerId, from, to]);
