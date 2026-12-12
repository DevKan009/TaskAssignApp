"use client";

import { useRef, useState, useTransition } from "react";
import { createTaskAction } from "@/lib/actions";
import type { Person, Task } from "@/lib/types";

/** compact = day panel quick add (title + assignee + Add). Otherwise the full /tasks form. */
export function NewTaskForm({
  people,
  defaultAssignee,
  dueDate,
  compact,
  onAdd,
}: {
  people: Person[];
  defaultAssignee: number;
  dueDate?: string;
  compact?: boolean;
  /** Called at once with the task being added, so the list can show it before the server answers. */
  onAdd?: (task: Task) => void;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);

  return (
    <form
      ref={ref}
      className={compact ? "grid gap-2" : "grid gap-2 sm:grid-cols-[1fr_auto_auto_auto] sm:items-start"}
      // onSubmit, not a form action: React resets an action form once it finishes, which would wipe the title
      // we put back when the save fails.
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        start(async () => {
          if (dueDate) fd.set("due_date", dueDate);
          const title = String(fd.get("title") ?? "").trim();
          const assignee = Number(fd.get("assignee_id")) || null;
          setError(null);
          setAdding(title);
          ref.current?.reset(); // the field is free for the next task straight away
          if (title)
            onAdd?.({
              id: -Date.now(),
              title,
              notes: null,
              assignee_id: assignee,
              created_by: null,
              due_date: dueDate ?? (String(fd.get("due_date") ?? "") || null),
              status: "open",
              done_at: null,
              done_by: null,
              given_on: new Date().toISOString().slice(0, 10),
              source: "manual",
              source_ref: null,
              created_at: null,
              updated_at: null,
            });
          const r = await createTaskAction(fd);
          setAdding(null);
          if ("error" in r) {
            setError(r.error);
            // put back what was typed so nothing is lost
            const f = ref.current;
            if (f) {
              const input = f.elements.namedItem("title") as HTMLInputElement | null;
              if (input) input.value = title;
            }
          }
        });
      }}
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
      <button type="submit" className="btn btn-primary">
        Add task
      </button>
      {!compact && pending && adding && <p className="text-sm text-ink-2 sm:col-span-4">Adding “{adding}”…</p>}
      {error && <p className="text-sm text-overdue sm:col-span-4">{error}</p>}
    </form>
  );
}
