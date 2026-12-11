"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { callText, parseCallLog, type CallLog } from "@/lib/calllog";
import { importCallLogAction } from "@/lib/chatActions";
import { sha1Hex } from "@/lib/chat/parse";
import { shortDate } from "@/lib/dates";
import type { Person } from "@/lib/types";

const keyOf = (r: { name: string; number: string }) => r.name || r.number || "Unknown";
const firstName = (s: string) => s.trim().toLowerCase().split(/\s+/)[0];

export function ImportCallLog({ ownerId, people }: { ownerId: number; people: Person[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [log, setLog] = useState<CallLog | null>(null);
  const [map, setMap] = useState<Record<string, number | "ignore">>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  async function onFile(f: File | undefined) {
    setError(null);
    setResult(null);
    setLog(null);
    if (!f) return;
    const parsed = parseCallLog(await f.text());
    if (!parsed.rows.length) {
      setError("Could not find calls in that file. It needs a date column and a type or direction column.");
      return;
    }
    const m: Record<string, number | "ignore"> = {};
    for (const r of parsed.rows) {
      const k = keyOf(r);
      if (k in m) continue;
      const hit = r.name ? people.find((p) => firstName(p.name) === firstName(r.name)) : undefined;
      m[k] = hit ? hit.id : "ignore";
    }
    setMap(m);
    setLog(parsed);
  }

  async function doImport() {
    if (!log) return;
    setBusy(true);
    setError(null);
    try {
      const out: { id: string; at: string; author: string; text: string }[] = [];
      for (const r of log.rows) {
        const target = map[keyOf(r)];
        const person = people.find((p) => p.id === target);
        if (!person) continue;
        const at = `${r.date}T${r.time}:00+05:30`;
        out.push({
          id: await sha1Hex(`${ownerId}|${at}|${r.direction}|${r.durationSec}`),
          at,
          author: person.name,
          text: callText(r.direction, r.durationSec),
        });
      }
      let added = 0;
      for (let i = 0; i < out.length; i += 500) {
        const res = await importCallLogAction(out.slice(i, i + 500));
        if ("error" in res) throw new Error(res.error);
        added += res.added;
      }
      setResult(`Imported ${added} calls (${out.length - added} already there).`);
      setLog(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const mapped = log ? log.rows.filter((r) => map[keyOf(r)] !== "ignore" && map[keyOf(r)] !== undefined).length : 0;

  return (
    <div className="grid gap-3">
      <div>
        <button type="button" className="btn" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          Import call log (CSV)
        </button>
      </div>
      {open && (
        <div className="panel p-4 grid gap-3 min-w-0">
          <input type="file" accept=".csv,text/csv" aria-label="Call log CSV" className="field w-full min-w-0 text-sm" disabled={busy} onChange={(e) => onFile(e.target.files?.[0])} />
          {error && <p className="text-sm text-overdue">{error}</p>}
          {result && <p className="text-sm">{result}</p>}
          {log && (
            <>
              <div className="overflow-x-auto">
                <table className="text-sm w-full">
                  <thead>
                    <tr className="text-left text-ink-2">
                      <th className="font-normal pr-3 py-1">Date</th>
                      <th className="font-normal pr-3">Time</th>
                      <th className="font-normal pr-3">Call</th>
                      <th className="font-normal">Contact</th>
                    </tr>
                  </thead>
                  <tbody>
                    {log.rows.slice(0, 10).map((r, i) => (
                      <tr key={i} className="border-t border-line">
                        <td className="pr-3 py-1 whitespace-nowrap">{shortDate(r.date)}</td>
                        <td className="pr-3">{r.time}</td>
                        <td className="pr-3 whitespace-nowrap">{callText(r.direction, r.durationSec)}</td>
                        <td>{keyOf(r)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-ink-2">
                {log.rows.length} calls found{log.skipped ? `, ${log.skipped} rows skipped` : ""}. Showing the first 10.
              </p>
              <div className="grid gap-2">
                <h3 className="text-base font-semibold">Who is who</h3>
                {Object.keys(map).map((k) => (
                  <label key={k} className="grid grid-cols-[1fr_auto] items-center gap-3 text-sm">
                    <span className="truncate">{k}</span>
                    <select
                      className="field"
                      value={String(map[k])}
                      onChange={(e) => setMap((m) => ({ ...m, [k]: e.target.value === "ignore" ? "ignore" : Number(e.target.value) }))}
                    >
                      <option value="ignore">Ignore</option>
                      {people.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <div>
                <button type="button" className="btn btn-primary" disabled={busy || mapped === 0} onClick={doImport}>
                  Import {mapped} calls
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
