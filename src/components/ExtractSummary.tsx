"use client";

import { useState } from "react";
import Link from "next/link";
import type { Person, Suggestion, Task } from "@/lib/types";
import { SuggestionRow } from "./SuggestionRow";

export const NO_KEY_LINE = "AI task extraction is not switched on yet. Ask whoever runs Taskpilot.";

export type ExtractModels = { transcribed?: string; extracted?: string };
export type ExtractResponse = {
  tasks: Pick<Task, "id" | "title">[];
  completions: Suggestion[];
  titles: Record<number, string>;
  models?: ExtractModels;
  transcript?: string | null;
};

/** Which models did the work, as a quiet metadata line. */
export function ModelLine({ models }: { models?: ExtractModels }) {
  const parts = [
    models?.transcribed && `Speech to text: ${models.transcribed}`,
    models?.extracted && `Tasks: ${models.extracted}`,
  ].filter(Boolean);
  if (!parts.length) return null;
  return <p className="text-xs text-ink-2">{parts.join(" · ")}</p>;
}

/** What an extraction run added. Tasks are already saved; open one to change it. */
export function ExtractSummary({ data, people, inboxLink }: { data: ExtractResponse; people: Person[]; inboxLink?: boolean }) {
  const [completions, setCompletions] = useState(data.completions);
  const n = data.tasks.length;
  const shown = data.tasks.slice(0, 3).map((t) => t.title);

  return (
    <div className="grid gap-2 min-w-0">
      {n === 0 && completions.length === 0 ? (
        <p className="text-sm text-ink-2">No new tasks found.</p>
      ) : (
        n > 0 && (
          <p className="text-sm">
            Added {n} {n === 1 ? "task" : "tasks"}: {shown.join("; ")}
            {n > shown.length && `; and ${n - shown.length} more`}.{" "}
            <span className="text-ink-2">Open a task to change it.</span>
            {inboxLink && (
              <>
                {" "}
                <Link href="/inbox#added" className="underline underline-offset-2">
                  See them in Inbox
                </Link>
              </>
            )}
          </p>
        )
      )}
      {completions.length > 0 && (
        <div className="grid gap-1">
          <p className="text-sm text-ink-2">These look finished. Confirm before they are marked done:</p>
          <ul>
            {completions.map((s) => (
              <SuggestionRow
                key={s.id}
                s={s}
                people={people}
                taskTitle={s.task_id ? data.titles[s.task_id] : undefined}
                onDone={(id) => setCompletions((c) => c.filter((x) => x.id !== id))}
              />
            ))}
          </ul>
        </div>
      )}
      {data.transcript && (
        <details className="text-sm">
          <summary className="cursor-pointer text-ink-2">Transcript</summary>
          <p className="whitespace-pre-wrap mt-1">{data.transcript}</p>
        </details>
      )}
      <ModelLine models={data.models} />
    </div>
  );
}
