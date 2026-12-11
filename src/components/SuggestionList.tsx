"use client";

import { useState, useTransition } from "react";
import { bulkSuggestionsAction } from "@/lib/chatActions";
import type { Person, Suggestion } from "@/lib/types";
import { SuggestionRow } from "./SuggestionRow";

export function SuggestionList({
  suggestions,
  people,
  titles,
}: {
  suggestions: Suggestion[];
  people: Person[];
  titles: Record<number, string>;
}) {
  return (
    <ul className="panel px-4">
      {suggestions.map((s) => (
        <SuggestionRow key={s.id} s={s} people={people} taskTitle={s.task_id ? titles[s.task_id] : undefined} />
      ))}
    </ul>
  );
}

export function SuggestionBulk() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const go = (mode: "accept" | "dismiss") =>
    start(async () => {
      const r = await bulkSuggestionsAction(mode);
      setError("error" in r ? r.error : null);
    });
  return (
    <div className="flex items-center gap-2">
      {error && <span className="text-sm text-overdue">{error}</span>}
      <button type="button" className="btn" disabled={pending} onClick={() => go("accept")}>
        Accept all
      </button>
      <button type="button" className="btn" disabled={pending} onClick={() => go("dismiss")}>
        Dismiss all
      </button>
    </div>
  );
}
