"use client";

import { useRef, useState, useTransition } from "react";
import { createTaskAction } from "@/lib/actions";
import type { Person } from "@/lib/types";

/** compact = day panel quick add (title + assignee + Add). Otherwise the full /tasks form. */
export function NewTaskForm({
  people,
  defaultAssignee,
  dueDate,
  compact,
}: {
  people: Person[];
  defaultAssignee: number;
  dueDate?: string;
  compact?: boolean;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      ref={ref}
      className={compact ? "grid gap-2" : "grid gap-2 sm:grid-cols-[1fr_auto_auto_auto] sm:items-start"}
      action={(fd) =>
        start(async () => {
          if (dueDate) fd.set("due_date", dueDate);
          const r = await createTaskAction(fd);
          if ("error" in r) setError(r.error);
          else {
            setError(null);
            ref.current?.reset();
          }
        })
      }
    >
      <div className="grid gap-2">
        <input
          name="title"
          required
          aria-label="Task title"
          placeholder={compact ? "Add a task for this day…" : "Task title"}
          className="field"
        />
        {!compact && <textarea name="notes" rows={1} aria-label="Notes" placeholder="Notes (optional)" className="field" />}
      </div>
      <select
        name="assignee_id"
        key={defaultAssignee}
        defaultValue={defaultAssignee}
        aria-label="Assignee"
        className="field"
      >
        {people.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
      {!compact && <input type="date" name="due_date" aria-label="Due date" className="field" />}
      <button type="submit" className="btn btn-primary" disabled={pending}>
        Add task
      </button>
      {error && <p className="text-sm text-overdue sm:col-span-4">{error}</p>}
    </form>
  );
}
