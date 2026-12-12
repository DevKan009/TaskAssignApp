import { createClient, type Client, type InValue } from "@libsql/client";
import { mkdirSync } from "node:fs";
import holidaysSeed from "../data/holidays-in.json" with { type: "json" };

const SCHEMA = `
CREATE TABLE IF NOT EXISTS people (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('employer','employee')),
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  notes TEXT,
  assignee_id INTEGER,
  created_by INTEGER,
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','done')),
  done_at TEXT,
  done_by INTEGER,
  given_on TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual' CHECK(source IN ('manual','whatsapp','voice','text','call')),
  source_ref TEXT,
  created_at TEXT,
  updated_at TEXT
);
CREATE INDEX IF NOT EXISTS tasks_assignee ON tasks(assignee_id);
CREATE TABLE IF NOT EXISTS holidays (
  id INTEGER PRIMARY KEY,
  date TEXT NOT NULL,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('gazetted','state','restricted','company'))
);
CREATE TABLE IF NOT EXISTS absences (
  id INTEGER PRIMARY KEY,
  person_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  note TEXT,
  created_at TEXT,
  UNIQUE(person_id, date)
);
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT
);
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  owner_id INTEGER NOT NULL,
  at TEXT NOT NULL,
  date TEXT NOT NULL,
  author TEXT,
  text TEXT,
  kind TEXT NOT NULL CHECK(kind IN ('text','voice','media','call','system')),
  attachment TEXT,
  transcript TEXT,
  import_id INTEGER,
  scanned_at TEXT
);
CREATE INDEX IF NOT EXISTS messages_owner_date ON messages(owner_id, date);
CREATE TABLE IF NOT EXISTS imports (
  id INTEGER PRIMARY KEY,
  owner_id INTEGER NOT NULL,
  filename TEXT,
  chat_name TEXT,
  first_at TEXT,
  last_at TEXT,
  added INTEGER,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS suggestions (
  id INTEGER PRIMARY KEY,
  owner_id INTEGER NOT NULL,
  action TEXT NOT NULL CHECK(action IN ('create','complete')),
  title TEXT,
  notes TEXT,
  assignee_name TEXT,
  due_date TEXT,
  task_id INTEGER,
  evidence TEXT,
  evidence_at TEXT,
  source TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','dismissed')),
  created_at TEXT
);
`;

type DbGlobal = typeof globalThis & { __daybookDb?: Promise<Client> };

async function init(): Promise<Client> {
  const url = process.env.DATABASE_URL || "file:./data/daybook.db";
  if (url.startsWith("file:")) mkdirSync("data", { recursive: true });
  const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN || undefined });
  await client.executeMultiple(SCHEMA);

  // Older databases lack messages.scanned_at (which messages the task scan has read). Add it once, and treat
  // everything up to each owner's old "last scan" bookmark as read, except voice notes: the old bookmark
  // skipped those whenever they had no transcript yet, so they get read again.
  const cols = await client.execute("PRAGMA table_info(messages)");
  if (!cols.rows.some((r) => r.name === "scanned_at")) {
    await client.execute("ALTER TABLE messages ADD COLUMN scanned_at TEXT");
    await client.execute({
      sql: `UPDATE messages SET scanned_at = ?
            WHERE kind <> 'voice' AND at <= COALESCE((SELECT value FROM meta WHERE key = 'last_scan:' || messages.owner_id), '')`,
      args: [new Date().toISOString()],
    });
    await client.execute({ sql: "UPDATE messages SET scanned_at = ? WHERE kind IN ('media','system') AND scanned_at IS NULL", args: [new Date().toISOString()] });
  }

  const now = new Date().toISOString();
  const people = await client.execute("SELECT COUNT(*) AS n FROM people");
  if (Number(people.rows[0].n) === 0) {
    const spec = process.env.PEOPLE || "Aryan:employer,Kanha:employee";
    const entries = spec
      .split(",")
      .map((s) => s.split(":").map((x) => x.trim()))
      .filter(([name, role]) => name && (role === "employer" || role === "employee"));
    if (entries.length) {
      await client.batch(
        entries.map(([name, role]) => ({
          sql: "INSERT INTO people(name, role, created_at) VALUES (?, ?, ?)",
          args: [name, role, now],
        })),
        "write",
      );
    }
  }

  // Older databases were created before the 'state' kind existed: rebuild the table once.
  const ddl = await client.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name='holidays'");
  if (!String(ddl.rows[0]?.sql ?? "").includes("'state'")) {
    await client.batch(
      [
        "ALTER TABLE holidays RENAME TO holidays_old",
        "CREATE TABLE holidays (id INTEGER PRIMARY KEY, date TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('gazetted','state','restricted','company')))",
        "INSERT INTO holidays(id, date, name, kind) SELECT id, date, name, kind FROM holidays_old",
        "DROP TABLE holidays_old",
      ],
      "write",
    );
  }

  // Older databases were created before the 'call' task source existed: rebuild the tasks table once.
  // The index moves with the renamed table and goes when it is dropped, so it is created again at the end.
  const tasksDdl = await client.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name='tasks'");
  if (!String(tasksDdl.rows[0]?.sql ?? "").includes("'call'")) {
    await client.batch(
      [
        "ALTER TABLE tasks RENAME TO tasks_old",
        `CREATE TABLE tasks (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  notes TEXT,
  assignee_id INTEGER,
  created_by INTEGER,
  due_date TEXT,
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','done')),
  done_at TEXT,
  done_by INTEGER,
  given_on TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'manual' CHECK(source IN ('manual','whatsapp','voice','text','call')),
  source_ref TEXT,
  created_at TEXT,
  updated_at TEXT
)`,
        `INSERT INTO tasks(id, title, notes, assignee_id, created_by, due_date, status, done_at, done_by, given_on, source, source_ref, created_at, updated_at)
         SELECT id, title, notes, assignee_id, created_by, due_date, status, done_at, done_by, given_on, source, source_ref, created_at, updated_at FROM tasks_old`,
        "DROP TABLE tasks_old",
        "CREATE INDEX IF NOT EXISTS tasks_assignee ON tasks(assignee_id)",
      ],
      "write",
    );
  }

  // Seed rows are added when missing, so new seed holidays reach existing databases too.
  await client.batch(
    (holidaysSeed as { date: string; name: string; kind: string }[]).map((h) => ({
      sql: "INSERT INTO holidays(date, name, kind) SELECT ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM holidays WHERE date=? AND name=? AND kind=?)",
      args: [h.date, h.name, h.kind, h.date, h.name, h.kind],
    })),
    "write",
  );
  return client;
}

export function getDb(): Promise<Client> {
  const g = globalThis as DbGlobal;
  g.__daybookDb ??= init().catch((e) => {
    g.__daybookDb = undefined;
    throw e;
  });
  return g.__daybookDb;
}

/** Run a SELECT and return plain objects. */
export async function all<T>(sql: string, args: InValue[] = []): Promise<T[]> {
  const db = await getDb();
  const rs = await db.execute({ sql, args });
  return rs.rows.map((row) => {
    const o: Record<string, unknown> = {};
    rs.columns.forEach((c, i) => {
      o[c] = row[i];
    });
    return o as T;
  });
}

export async function one<T>(sql: string, args: InValue[] = []): Promise<T | null> {
  return (await all<T>(sql, args))[0] ?? null;
}

export async function run(sql: string, args: InValue[] = []) {
  const db = await getDb();
  return db.execute({ sql, args });
}
