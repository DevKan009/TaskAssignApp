"use client";

import { useState, useTransition } from "react";
import { acceptSuggestionAction, dismissSuggestionAction } from "@/lib/chatActions";
import { initials, shortDate } from "@/lib/dates";
import type { Person, Suggestion } from "@/lib/types";

function matchPerson(name: string | null, people: Person[]) {
  const first = (name ?? "").trim().toLowerCase().split(/\s+/)[0];
  return people.find((p) => p.name.toLowerCase().split(/\s+/)[0] === first);
}

export function SuggestionRow({
  s,
  people,
  taskTitle,
  onDone,
}: {
  s: Suggestion;
  people: Person[];
  taskTitle?: string;
  onDone?: (id: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const assignee = matchPerson(s.assignee_name, people);
  const isComplete = s.action === "complete";

  function accept(fd: FormData) {
    start(async () => {
      fd.set("id", String(s.id));
      const r = await acceptSuggestionAction(fd);
      if ("error" in r) setError(r.error);
      else onDone?.(s.id);
    });
  }
  function dismiss() {
    start(async () => {
      const r = await dismissSuggestionAction(s.id);
      if ("error" in r) setError(r.error);
      else onDone?.(s.id);
    });
  }

  return (
    <li className="border-b border-line last:border-b-0 py-2.5 grid gap-1.5">
      <div className="flex items-center gap-3 min-h-8">
        <span aria-hidden className="w-5 h-5 rounded-full border-[1.5px] border-dot shrink-0" />
        <span className="flex-1 min-w-0 text-sm font-medium">{isComplete ? `Mark done: ${taskTitle ?? "a task"}` : s.title}</span>
        {!isComplete && s.due_date && <span className="text-sm text-ink-2 shrink-0">{shortDate(s.due_date)}</span>}
        {!isComplete && assignee && (
          <span className="initials" title={assignee.name}>
            {initials(assignee.name)}
          </span>
        )}
      </div>
      {s.evidence && (
        <blockquote className="pl-8 text-[0.8125rem] italic text-ink-2 line-clamp-3">
          {s.evidence}
          {s.evidence_at && <span className="not-italic"> · {shortDate(s.evidence_at.slice(0, 10))}</span>}
        </blockquote>
      )}
      {editing ? (
        <form className="pl-8 grid gap-2" action={accept}>
          <input name="title" defaultValue={s.title ?? ""} aria-label="Title" className="field" required />
          <textarea name="notes" defaultValue={s.notes ?? ""} aria-label="Notes" placeholder="Notes" rows={2} className="field" />
          <div className="flex flex-wrap gap-2">
            <select name="assignee_id" defaultValue={assignee?.id ?? people[0]?.id} aria-label="Assignee" className="field">
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input type="date" name="due_date" defaultValue={s.due_date ?? ""} aria-label="Due date" className="field" />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="btn btn-primary" disabled={pending}>
              Accept
            </button>
            <button type="button" className="btn" onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="pl-8 flex gap-2">
          <button type="button" className="btn btn-primary" disabled={pending} onClick={() => accept(new FormData())}>
            Accept
          </button>
          {!isComplete && (
            <button type="button" className="btn" disabled={pending} onClick={() => setEditing(true)}>
              Edit
            </button>
          )}
          <button type="button" className="btn" disabled={pending} onClick={dismiss}>
            Dismiss
          </button>
        </div>
      )}
      {error && <p className="pl-8 text-sm text-overdue">{error}</p>}
    </li>
  );
}
