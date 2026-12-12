import Link from "next/link";
import { NewTaskForm } from "@/components/NewTaskForm";
import { PersonSelect } from "@/components/PersonSelect";
import { TaskRow } from "@/components/TaskRow";
import { requireMe } from "@/lib/auth";
import { dotDate, monthTitle } from "@/lib/dates";
import { todayIST } from "@/lib/ist.ts";
import { listPeopleCached as listPeople } from "@/lib/cached.ts";
import { listTasks, resolveWho } from "@/lib/queries.ts";
import type { Task } from "@/lib/types";

export const dynamic = "force-dynamic";

const TABS = [
  ["open", "Open"],
  ["done", "Done"],
  ["all", "All"],
] as const;

export default async function TasksPage({ searchParams }: PageProps<"/tasks">) {
  const sp = await searchParams;
  const today = todayIST();
  const [me, people] = await Promise.all([requireMe(), listPeople()]);
  const who = resolveWho(typeof sp.who === "string" ? sp.who : undefined, me, people);
  const status = sp.status === "done" || sp.status === "all" ? sp.status : "open";
  const all = await listTasks(who.ids);
  const tasks = all.filter((t) => status === "all" || t.status === status);

  // Open: soonest due first, no-due-date tasks last. Done / All: newest first.
  const sorted = [...tasks].sort((a, b) => {
    if (status === "open") {
      if (!a.due_date !== !b.due_date) return a.due_date ? -1 : 1;
      return dotDate(a).localeCompare(dotDate(b)) || a.id - b.id;
    }
    return dotDate(b).localeCompare(dotDate(a)) || b.id - a.id;
  });

  const groups: { key: string; title: string; tasks: Task[] }[] = [];
  for (const t of sorted) {
    const key = status === "open" && !t.due_date ? "none" : dotDate(t).slice(0, 7);
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push((g = { key, title: key === "none" ? "No due date" : monthTitle(key), tasks: [] }));
    g.tasks.push(t);
  }

  const defaultAssignee =
    who.ids?.length === 1 ? who.ids[0] : me.role === "employer" ? (people.find((p) => p.role === "employee") ?? people[0]).id : me.id;
  const tabHref = (s: string) => `/tasks?status=${s}&who=${who.value}`;

  return (
    <div className="grid gap-6 max-w-3xl">
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <h1 className="text-2xl font-semibold">Tasks</h1>
        <PersonSelect people={people} value={who.value} basePath="/tasks" params={{ status }} />
      </div>

      <section className="panel p-4 grid gap-3" aria-label="New task">
        <h2 className="text-base font-semibold">New task</h2>
        <NewTaskForm people={people} defaultAssignee={defaultAssignee} />
      </section>

      <div className="inline-flex panel p-0.5 w-fit" role="group" aria-label="Status">
        {TABS.map(([v, label]) => (
          <Link
            key={v}
            href={tabHref(v)}
            aria-current={status === v ? "true" : undefined}
            className={`px-4 py-1 rounded-md text-sm transition-colors duration-150 ${
              status === v ? "bg-ink text-surface font-medium" : "text-ink-2 hover:text-ink"
            }`}
          >
            {label}
          </Link>
        ))}
      </div>

      {groups.length === 0 ? (
        <p className="text-sm text-ink-2">{status === "done" ? "Nothing done yet." : "No tasks here."}</p>
      ) : (
        groups.map((g) => (
          <section key={g.key} className="grid gap-1">
            <h2 className="text-base font-semibold px-1">{g.title}</h2>
            <ul className="panel">
              {g.tasks.map((t) => (
                <TaskRow key={t.id} task={t} people={people} today={today} />
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
