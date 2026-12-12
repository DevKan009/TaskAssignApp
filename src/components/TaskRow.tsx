"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Check } from "lucide-react";
import { deleteTaskAction, toggleTaskAction, updateTaskAction } from "@/lib/actions";
import { initials, shortDate } from "@/lib/dates";
import type { Person, Task } from "@/lib/types";

const SOURCE_TEXT: Record<Task["source"], string> = {
  manual: "",
  whatsapp: "from WhatsApp",
  voice: "from a voice note",
  call: "from a call",
  text: "from pasted text",
};

export function TaskRow({ task, people, today, flush }: { task: Task; people: Person[]; today: string; flush?: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [done, setDone] = useOptimistic(task.status === "done");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const assignee = people.find((p) => p.id === task.assignee_id);
  const creator = people.find((p) => p.id === task.created_by);
  const overdue = !done && !!task.due_date && task.due_date < today;

  const provenance = [
    creator ? `Added by ${creator.name}` : "Added",
    [SOURCE_TEXT[task.source], shortDate(task.source_ref?.slice(0, 10) || task.given_on)].filter(Boolean).join(", "),
  ].join(" · ");

  function toggle() {
    start(async () => {
      setDone(!done);
      const r = await toggleTaskAction(task.id, !done);
      if ("error" in r) setError(r.error);
    });
  }

  function remove() {
    if (!confirmDelete) {
      setConfirmDelete(true);
      setTimeout(() => setConfirmDelete(false), 3000);
      return;
    }
    start(async () => {
      const r = await deleteTaskAction(task.id);
      if ("error" in r) setError(r.error);
    });
  }

  return (
    <li className="border-b border-line last:border-b-0" data-pending={pending || undefined}>
      <div className={`flex items-center gap-3 py-2.5 min-h-11 ${flush ? "px-0" : "px-3"}`}>
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={`${done ? "Reopen" : "Mark done"}: ${task.title}`}
          className="check"
          onClick={toggle}
        >
          <Check size={14} strokeWidth={2.5} />
        </button>
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className={`flex-1 min-w-0 text-left text-sm font-medium truncate ${done ? "text-ink-2 line-through" : "text-ink"}`}
        >
          {task.title}
        </button>
        {task.due_date && !flush && (
          <span className={`text-sm shrink-0 ${overdue ? "text-overdue" : "text-ink-2"}`}>{shortDate(task.due_date)}</span>
        )}
        {assignee && (
          <span className="initials" title={assignee.name}>
            {initials(assignee.name)}
          </span>
        )}
      </div>

      {open && (
        <form
          className={`pb-3 grid gap-2 ${flush ? "pl-8" : "px-3 pl-[44px]"}`}
          action={(fd) =>
            start(async () => {
              fd.set("id", String(task.id));
              const r = await updateTaskAction(fd);
              if ("error" in r) setError(r.error);
              else {
                setError(null);
                setOpen(false);
              }
            })
          }
        >
          <input name="title" defaultValue={task.title} aria-label="Title" className="field" required />
          <textarea name="notes" defaultValue={task.notes ?? ""} aria-label="Notes" placeholder="Notes" rows={2} className="field" />
          <div className="flex flex-wrap gap-2">
            <select name="assignee_id" defaultValue={people.some((p) => p.id === task.assignee_id) ? task.assignee_id! : ""} aria-label="Assignee" className="field">
              {!people.some((p) => p.id === task.assignee_id) && <option value="">Unassigned</option>}
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input type="date" name="due_date" defaultValue={task.due_date ?? ""} aria-label="Due date" className="field" />
          </div>
          {error && <p className="text-sm text-overdue">{error}</p>}
          <div className="flex items-center gap-2">
            <button type="submit" className="btn btn-primary" disabled={pending}>
              Save
            </button>
            <button type="button" className="btn" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button type="button" onClick={remove} className="ml-auto text-sm text-overdue underline underline-offset-3">
              {confirmDelete ? "Click again to delete" : "Delete"}
            </button>
          </div>
          <p className="text-xs text-ink-2">{provenance}</p>
        </form>
      )}
      {!open && error && <p className={`pb-2 text-sm text-overdue ${flush ? "pl-8" : "px-3 pl-[44px]"}`}>{error}</p>}
    </li>
  );
}
