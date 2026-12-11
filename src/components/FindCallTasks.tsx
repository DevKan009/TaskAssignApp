"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Person } from "@/lib/types";
import { ExtractSummary, NO_KEY_LINE, type ExtractResponse } from "./ExtractSummary";

/** Extract tasks from one call's transcript. `auto` runs it as soon as a fresh transcript is ready. */
export function FindCallTasks({ callId, people, aiEnabled, auto }: { callId: string; people: Person[]; aiEnabled: boolean; auto?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExtractResponse | null>(null);
  const ran = useRef(false);

  function run() {
    setError(null);
    setResult(null);
    start(async () => {
      try {
        const res = await fetch("/api/ai/extract", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ callId }),
        });
        const data = await res.json();
        if (data.tasks) setResult(data);
        if (!res.ok) return setError(data.error ?? "Could not extract tasks. Try again.");
        router.refresh();
      } catch {
        setError("Could not reach the server. Check your connection and try again.");
      }
    });
  }

  useEffect(() => {
    if (auto && aiEnabled && !ran.current) {
      ran.current = true;
      run();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, aiEnabled]);

  return (
    <div className="grid gap-2 mt-1 min-w-0">
      <div>
        <button type="button" className="btn" disabled={!aiEnabled || pending} onClick={run}>
          {pending ? "Extracting tasks…" : "Extract and add tasks"}
        </button>
      </div>
      {!aiEnabled && <p className="text-sm text-ink-2">{NO_KEY_LINE}</p>}
      {error && <p className="text-sm text-overdue">{error}</p>}
      {result && <ExtractSummary key={result.tasks.length + ":" + result.completions.length} data={result} people={people} inboxLink />}
    </div>
  );
}
