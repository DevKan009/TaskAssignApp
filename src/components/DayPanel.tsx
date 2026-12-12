"use client";

import { useOptimistic, useState, useTransition } from "react";
import { setAbsentAction } from "@/lib/actions";
import { longDate } from "@/lib/dates";
import type { Cell } from "@/lib/calendar";
import type { Absence, Message, Person, Task } from "@/lib/types";
import { HoldButton } from "./HoldButton";
import { ConversationSection } from "./ConversationSection";
import { NewTaskForm } from "./NewTaskForm";
import { TellTaskpilot } from "./TellTaskpilot";
import { TaskRow } from "./TaskRow";

export function DayPanel({
  cell,
  tasks,
  people,
  me,
  today,
  absences,
  viewPersonId,
  messages,
  aiEnabled,
}: {
  cell: Cell;
  tasks: Task[];
  people: Person[];
  me: Person;
  today: string;
  absences: Absence[];
  viewPersonId: number | null;
  messages: Message[];
  aiEnabled: boolean;
}) {
  const employer = me.role === "employer";
  const defaultAssignee = viewPersonId ?? (employer ? (people.find((p) => p.role === "employee") ?? people[0]).id : me.id);
  const [target, setTarget] = useState<number>(viewPersonId ?? (employer ? defaultAssignee : me.id));
  const targetId = employer ? target : me.id;
  const targetAbsent = absences.some((a) => a.person_id === targetId && a.date === cell.date);
  const [pending, start] = useTransition();
  // A task being added shows in the list at once; the server refresh swaps in the saved one.
  const [list, addOptimistic] = useOptimistic(tasks, (cur, t: Task) => [...cur, t]);
  const [error, setError] = useState<string | null>(null);

  function setAbsent(absent: boolean) {
    start(async () => {
      const r = await setAbsentAction(targetId, cell.date, absent);
      setError("error" in r ? r.error : null);
    });
  }

  return (
    <section className="panel p-4 grid gap-4 content-start min-w-0" aria-label={longDate(cell.date)}>
      <header>
        <h2 className="text-xl font-semibold">{longDate(cell.date)}</h2>
        {cell.holiday && <p className="text-sm text-holiday-ink mt-0.5">{cell.holiday.name}</p>}
        {cell.absentNames.length > 0 && (
          <p className="text-sm text-ink-2 mt-0.5">
            {viewPersonId === null ? `Absent: ${cell.absentNames.join(", ")}` : "Absent"}
          </p>
        )}
      </header>

      <div>
        <h3 className="text-base font-semibold mb-1">Tasks</h3>
        {list.length === 0 ? (
          <p className="text-sm text-ink-2 py-2">Nothing on this day.</p>
        ) : (
          <ul>
            {list.map((t) => (
              <TaskRow key={t.id} task={t} people={people} today={today} flush />
            ))}
          </ul>
        )}
      </div>

      <NewTaskForm
        compact
        people={people}
        defaultAssignee={defaultAssignee}
        dueDate={cell.date}
        onAdd={(t) => {
          // only if it would still be in this view once the server answers
          if (viewPersonId === null || t.assignee_id === viewPersonId) addOptimistic(t);
        }}
      />

      <div className="grid gap-2 border-t border-line pt-3">
        <h3 className="text-base font-semibold">Tell Taskpilot</h3>
        <TellTaskpilot inline aiEnabled={aiEnabled} people={people} date={cell.date} />
      </div>

      <ConversationSection date={cell.date} messages={messages} people={people} me={me} aiEnabled={aiEnabled} />

      <details className="border-t border-line pt-3">
        <summary className="text-sm text-ink-2 cursor-pointer select-none">Day options</summary>
        <div className="grid gap-3 pt-3">
          {employer && (
            <label className="grid gap-1 text-sm text-ink-2">
              Person
              <select className="field text-ink" value={target} onChange={(e) => setTarget(Number(e.target.value))}>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <HoldButton
            key={`${targetId}-${cell.date}-${targetAbsent}`}
            label={targetAbsent ? "Remove absent mark" : "Mark absent"}
            disabled={pending}
            onComplete={() => setAbsent(!targetAbsent)}
          />
          {error && <p className="text-sm text-overdue">{error}</p>}
        </div>
      </details>
    </section>
  );
}
