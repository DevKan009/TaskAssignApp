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
  // Edits and deletes show at once; the server refresh then replaces them with the saved row, or they roll back on error.
  const [shown, setShown] = useOptimistic<Task, Partial<Task>>(task, (cur, patch) => ({ ...cur, ...patch }));
  const [gone, setGone] = useOptimistic(false);
  const [openView, setOpenView] = useOptimistic(open); // the form closes at once on Save, and reopens if the save fails
  const [draft, setDraft] = useState<FormData | null>(null); // what was typed, so a failed save can reopen with it
  const temp = task.id < 0; // an added task the server has not confirmed yet
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const assignee = people.find((p) => p.id === shown.assignee_id);
  const creator = people.find((p) => p.id === task.created_by);
  const overdue = !done && !!shown.due_date && shown.due_date < today;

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
      setGone(true);
      const r = await deleteTaskAction(task.id);
      if ("error" in r) setError(r.error);
    });
  }

  if (gone) return null;

  return (
    <li className="border-b border-line last:border-b-0" data-pending={pending || undefined}>
      <div className={`flex items-center gap-3 py-2.5 min-h-11 ${flush ? "px-0" : "px-3"}`}>
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={`${done ? "Reopen" : "Mark done"}: ${task.title}`}
          disabled={temp}
          className="check"
          onClick={toggle}
        >
          <Check size={14} strokeWidth={2.5} />
        </button>
        <button
          type="button"
          aria-expanded={openView}
          disabled={temp}
          onClick={() => {
            setDraft(null);
            setOpen((o) => !o);
          }}
          className={`flex-1 min-w-0 text-left text-sm font-medium truncate ${done ? "text-ink-2 line-through" : "text-ink"}`}
        >
          {shown.title}
        </button>
        {shown.due_date && !flush && (
          <span className={`text-sm shrink-0 ${overdue ? "text-overdue" : "text-ink-2"}`}>{shortDate(shown.due_date)}</span>
        )}
        {assignee && (
          <span className="initials" title={assignee.name}>
            {initials(assignee.name)}
          </span>
        )}
      </div>

      {openView && (
        <form
          className={`pb-3 grid gap-2 ${flush ? "pl-8" : "px-3 pl-[44px]"}`}
          action={(fd) =>
            start(async () => {
              fd.set("id", String(task.id));
              const assigneeId = Number(fd.get("assignee_id"));
              setShown({
                title: String(fd.get("title") ?? "").trim() || task.title,
                notes: String(fd.get("notes") ?? "").trim() || null,
                due_date: String(fd.get("due_date") ?? "") || null,
                ...(assigneeId > 0 ? { assignee_id: assigneeId } : {}),
              });
              setDraft(fd);
              setOpenView(false);
              const r = await updateTaskAction(fd);
              if ("error" in r) setError(r.error); // the form comes back, filled with what was typed
              else {
                setError(null);
                setDraft(null);
                setOpen(false);
              }
            })
          }
        >
          <input name="title" defaultValue={String(draft?.get("title") ?? task.title)} aria-label="Title" className="field" required />
          <textarea name="notes" defaultValue={String(draft?.get("notes") ?? task.notes ?? "")} aria-label="Notes" placeholder="Notes" rows={2} className="field" />
          <div className="flex flex-wrap gap-2">
            <select name="assignee_id" defaultValue={String(draft?.get("assignee_id") ?? (people.some((p) => p.id === task.assignee_id) ? task.assignee_id! : ""))} aria-label="Assignee" className="field">
              {!people.some((p) => p.id === task.assignee_id) && <option value="">Unassigned</option>}
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input type="date" name="due_date" defaultValue={String(draft?.get("due_date") ?? task.due_date ?? "")} aria-label="Due date" className="field" />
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
