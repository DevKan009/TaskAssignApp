"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { Person } from "@/lib/types";
import { ExtractSummary, NO_KEY_LINE, type ExtractResponse } from "./ExtractSummary";

/** Extract tasks from imported chat messages and add them. */
export function FindTasks({ aiEnabled, people }: { aiEnabled: boolean; people: Person[] }) {
  const router = useRouter();
  const [range, setRange] = useState("since");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<(ExtractResponse & { scanned?: number }) | null>(null);

  function run() {
    setError(null);
    setResult(null);
    start(async () => {
      try {
        const res = await fetch("/api/ai/extract", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ range }),
        });
        const data = await res.json();
        if (data.tasks) setResult(data);
        if (!res.ok) setError(data.error ?? "Could not extract tasks. Try again.");
        router.refresh();
      } catch {
        setError("Could not reach the server. Check your connection and try again.");
      }
    });
  }

  return (
    <div className="grid gap-2 min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <select className="field" aria-label="Range" value={range} disabled={!aiEnabled} onChange={(e) => setRange(e.target.value)}>
          <option value="since">Since last scan</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
          <option value="all">All</option>
        </select>
        <button type="button" className="btn btn-primary" disabled={!aiEnabled || pending} onClick={run}>
          {pending ? "Extracting tasks…" : "Extract and add tasks"}
        </button>
      </div>
      {!aiEnabled && <p className="text-sm text-ink-2">{NO_KEY_LINE}</p>}
      {error && <p className="text-sm text-overdue">{error}</p>}
      {result && result.scanned === 0 && !error && <p className="text-sm text-ink-2">{range === "since" ? "No new messages since the last scan." : "No messages to read in that range."}</p>}
      {result && result.scanned !== 0 && <ExtractSummary key={result.tasks.length + ":" + result.completions.length} data={result} people={people} />}
    </div>
  );
}
