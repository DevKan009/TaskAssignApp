import { dotDate, gridDays } from "./dates";
import { toISTDate } from "./ist.ts";
import type { Absence, Holiday, Person, Task } from "./types";

export type DotState = "open" | "done" | "overdue";
export type Cell = {
  date: string;
  inMonth: boolean;
  sunday: boolean;
  today: boolean;
  dots: DotState[];
  done: boolean;
  holiday: { name: string; kind: Holiday["kind"] } | null;
  absentNames: string[];
  convo: boolean;
};

export type MonthData = {
  cells: Cell[];
  tasksByDay: Record<string, Task[]>;
  counts: { given: number; done: number; open: number; overdue: number; absent: number; holidays: number };
};

export function buildMonth(args: {
  month: string;
  today: string;
  tasks: Task[];
  holidays: Holiday[];
  absences: Absence[];
  people: Person[];
  filterIds: number[] | null;
  convoDates?: Set<string>;
}): MonthData {
  const { month, today, tasks, holidays, absences, people, filterIds, convoDates } = args;
  const days = gridDays(month);
  const inFilter = (id: number) => filterIds === null || filterIds.includes(id);

  const byDot = new Map<string, Task[]>();
  const doneOn = new Map<string, Task[]>();
  for (const t of tasks) {
    const d = dotDate(t);
    (byDot.get(d) ?? byDot.set(d, []).get(d)!).push(t);
    if (t.status === "done" && t.done_at) {
      const dd = toISTDate(t.done_at);
      (doneOn.get(dd) ?? doneOn.set(dd, []).get(dd)!).push(t);
    }
  }

  const holidayBy = new Map<string, { name: string; kind: Holiday["kind"] }>();
  for (const h of holidays) {
    const cur = holidayBy.get(h.date);
    if (!cur || (cur.kind === "restricted" && h.kind !== "restricted")) holidayBy.set(h.date, { name: h.name, kind: h.kind });
  }
  const nameOf = new Map(people.map((p) => [p.id, p.name]));

  const cells: Cell[] = [];
  const tasksByDay: Record<string, Task[]> = {};
  for (const date of days) {
    const planned = byDot.get(date) ?? [];
    const completed = doneOn.get(date) ?? [];
    const merged = [...planned, ...completed.filter((t) => !planned.includes(t))].sort(
      (a, b) => Number(a.status === "done") - Number(b.status === "done") || a.id - b.id,
    );
    if (merged.length) tasksByDay[date] = merged;
    const inMonth = date.startsWith(month);
    cells.push({
      date,
      inMonth,
      sunday: new Date(date + "T00:00:00Z").getUTCDay() === 0,
      today: date === today,
      dots: inMonth
        ? planned.slice(0, 5).map((t): DotState =>
            t.status === "done" ? "done" : t.due_date && t.due_date < today ? "overdue" : "open",
          )
        : [],
      convo: !!convoDates?.has(date),
      done: completed.length > 0,
      holiday: holidayBy.get(date) ?? null,
      absentNames: absences
        .filter((a) => a.date === date && inFilter(a.person_id))
        .map((a) => nameOf.get(a.person_id) ?? "Someone"),
    });
  }

  const inMonthTasks = tasks.filter((t) => dotDate(t).startsWith(month));
  const counts = {
    given: inMonthTasks.length,
    done: inMonthTasks.filter((t) => t.status === "done").length,
    open: inMonthTasks.filter((t) => t.status === "open").length,
    overdue: inMonthTasks.filter((t) => t.status === "open" && t.due_date && t.due_date < today).length,
    absent: absences.filter((a) => a.date.startsWith(month) && inFilter(a.person_id)).length,
    holidays: holidays.filter((h) => h.date.startsWith(month) && h.kind !== "restricted").length,
  };
  return { cells, tasksByDay, counts };
}
