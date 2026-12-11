"use client";

import { useRef, useState, useTransition } from "react";
import { logCallAction } from "@/lib/chatActions";
import type { Message, Person } from "@/lib/types";
import { CallTools } from "./CallTools";
import { MessageList } from "./MessageList";

export function ConversationSection({
  date,
  messages,
  people,
  me,
  aiEnabled,
}: {
  date: string;
  messages: Message[];
  people: Person[];
  me: Person;
  aiEnabled: boolean;
}) {
  const ref = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <details className="border-t border-line pt-3">
      <summary className="text-base font-semibold cursor-pointer select-none">Conversation ({messages.length})</summary>
      <div className="grid gap-4 pt-3">
        <MessageList messages={messages} people={people} aiEnabled={aiEnabled} />
        <CallTools date={date} people={people} me={me} aiEnabled={aiEnabled} />
        <form
          ref={ref}
          className="grid gap-2"
          action={(fd) =>
            start(async () => {
              fd.set("date", date);
              const r = await logCallAction(fd);
              if ("error" in r) setError(r.error);
              else {
                setError(null);
                ref.current?.reset();
              }
            })
          }
        >
          <h4 className="text-sm font-semibold">Log a call</h4>
          <div className="grid grid-cols-2 gap-2">
            <input type="time" name="time" required aria-label="Time" className="field" />
            <input type="number" name="duration" min={0} max={1440} aria-label="Duration in minutes" placeholder="Minutes" className="field" />
          </div>
          <select name="person_id" aria-label="With whom" className="field">
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <input name="note" aria-label="Note" placeholder="Note" className="field" />
          <div>
            <button type="submit" className="btn" disabled={pending}>
              Log call
            </button>
          </div>
          {error && <p className="text-sm text-overdue">{error}</p>}
        </form>
      </div>
    </details>
  );
}
