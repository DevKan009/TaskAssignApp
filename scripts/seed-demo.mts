// Demo data for screenshots. Inserts only when the tasks table is empty.
import { all, getDb, run } from "../src/lib/db.ts";

type P = { id: number; name: string };

const db = await getDb();
const count = Number((await db.execute("SELECT COUNT(*) AS n FROM tasks")).rows[0].n);
if (count > 0) {
  console.log("Tasks table is not empty. Demo seed skipped.");
  process.exit(0);
}

const people = await all<P>("SELECT id, name FROM people");
const kanha = people.find((p) => p.name === "Kanha")?.id;
const aryan = people.find((p) => p.name === "Aryan")?.id;
if (!kanha || !aryan) throw new Error("Expected people named Kanha and Aryan. Check the PEOPLE env var.");

const iso = (local: string) => new Date(local + "+05:30").toISOString();

// [title, notes, createdBy, given_on, due_date, doneAtLocal]
const rows: [string, string | null, number, string, string | null, string | null][] = [
  ["Cut 30s product teaser", "Use the brand intro from the shared drive.", aryan, "2026-12-01", "2026-12-03", "2026-12-03T16:20:00"],
  ["Write Meta ad copy, 3 variants", null, aryan, "2026-12-01", "2026-12-02", "2026-12-02T12:05:00"],
  ["Colour-grade interview footage", "Warm look, keep skin tones natural.", aryan, "2026-12-02", "2026-12-04", "2026-12-04T18:40:00"],
  ["Draft homepage hero copy", null, aryan, "2026-12-03", "2026-12-07", "2026-12-07T11:15:00"],
  ["Export captions for reel 14", null, kanha, "2026-12-04", null, "2026-12-05T10:30:00"],
  ["Set up Meta pixel on the website", "Check the purchase event fires.", aryan, "2026-12-07", "2026-12-09", "2026-12-09T15:00:00"],
  ["Thumbnail set for YouTube", null, aryan, "2026-12-08", "2026-12-10", "2026-12-10T17:25:00"],
  ["Send revised invoice template", "Add GST number and the new bank details.", aryan, "2026-12-03", "2026-12-08", null],
  ["Edit launch reel, version 2", "Client wants a faster open.", aryan, "2026-12-09", "2026-12-14", null],
  ["Website copy: pricing section", null, aryan, "2026-12-10", "2026-12-15", null],
  ["Meta ads: new audience test", "Two audiences, same creative.", aryan, "2026-12-10", "2026-12-16", null],
  ["Cut client testimonial for Reels", null, aryan, "2026-12-11", "2026-12-18", null],
  ["Proofread website copy", null, kanha, "2026-12-11", "2026-12-22", null],
  ["Plan January content calendar", null, aryan, "2026-12-11", "2026-12-29", null],
  ["Organise raw footage folders", null, kanha, "2026-12-10", null, null],
];

const now = new Date().toISOString();
for (const [title, notes, by, given, due, doneAt] of rows) {
  await run(
    `INSERT INTO tasks(title, notes, assignee_id, created_by, due_date, status, done_at, done_by, given_on, source, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'manual', ?, ?)`,
    [title, notes, kanha, by, due, doneAt ? "done" : "open", doneAt ? iso(doneAt) : null, doneAt ? kanha : null, given, now, now],
  );
}

await run("INSERT OR IGNORE INTO absences(person_id, date, note, created_at) VALUES (?, '2026-12-08', 'Unwell', ?)", [kanha, now]);
await run("INSERT INTO holidays(date, name, kind) VALUES ('2026-12-31', 'Year-end closure', 'company')");

console.log(`Seeded ${rows.length} demo tasks, 1 absence and 1 company holiday.`);
