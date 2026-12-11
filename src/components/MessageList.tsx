"use client";

import type { Message, Person } from "@/lib/types";
import { FindCallTasks } from "./FindCallTasks";

export function MessageList({ messages, people, aiEnabled }: { messages: Message[]; people?: Person[]; aiEnabled?: boolean }) {
  if (messages.length === 0) return <p className="text-sm text-ink-2">No messages on this day.</p>;
  return (
    <ul className="grid gap-2">
      {messages.map((m) => (
        <li key={m.id} className="grid grid-cols-[3rem_1fr] gap-2 text-sm">
          <span className="text-ink-2">{m.at.slice(11, 16)}</span>
          <div className="min-w-0">
            <span className="font-medium">{(m.author ?? "System").split(/\s+/)[0]}</span>{" "}
            {m.kind === "voice" ? (
              <>
                <span>Voice note</span>
                {m.transcript && <p className="text-ink-2 mt-0.5 break-words">{m.transcript}</p>}
              </>
            ) : m.kind === "media" ? (
              <span className="text-ink-2 break-all">{m.attachment}</span>
            ) : m.kind === "call" ? (
              <>
                <span>{m.text && m.text !== "" ? m.text : "Call"}</span>
                {m.transcript && (
                  <details className="mt-1">
                    <summary className="text-ink-2 cursor-pointer select-none">Transcript</summary>
                    <p className="text-ink-2 mt-1 whitespace-pre-wrap break-words">{m.transcript}</p>
                    {people && <FindCallTasks callId={m.id} people={people} aiEnabled={!!aiEnabled} />}
                  </details>
                )}
              </>
            ) : (
              <span className="break-words whitespace-pre-wrap">{m.text}</span>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
