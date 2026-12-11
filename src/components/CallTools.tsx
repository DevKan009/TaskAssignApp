"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Mic } from "lucide-react";
import { istWall, runCallPipeline } from "@/lib/audio/callPipeline";
import type { Person } from "@/lib/types";
import { FindCallTasks } from "./FindCallTasks";
import { ModelLine } from "./ExtractSummary";
import { useRecorder } from "./RecorderProvider";
import { NO_KEY_LINE } from "./ExtractSummary";

/** "Add call recording" (upload) and "Record a call" (live). */
export function CallTools({ date, people, me, aiEnabled }: { date: string; people: Person[]; me: Person; aiEnabled: boolean }) {
  const router = useRouter();
  const recorder = useRecorder();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [time, setTime] = useState("09:00");
  const defaults = [me.id, ...people.filter((p) => p.role === "employer").map((p) => p.id)];
  const [who, setWho] = useState<number[]>([...new Set(defaults)]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [callId, setCallId] = useState<string | null>(null);
  const [model, setModel] = useState("");
  const ctl = useRef<AbortController | null>(null);

  function pick(f: File | undefined) {
    setFile(f ?? null);
    setCallId(null);
    setError(null);
    if (f) {
      const wall = istWall(new Date(f.lastModified));
      setTime(wall.slice(11, 16));
    }
  }

  async function go() {
    if (!file) return;
    setError(null);
    setCallId(null);
    setBusy(true);
    ctl.current = new AbortController();
    const names = people.filter((p) => who.includes(p.id)).map((p) => p.name);
    const other = people.find((p) => who.includes(p.id) && p.id !== me.id) ?? me;
    try {
      const { id, model } = await runCallPipeline({
        blob: file,
        filename: file.name,
        at: `${date}T${time}:00+05:30`,
        participants: names,
        author: other.name,
        signal: ctl.current.signal,
        onProgress: setProgress,
      });
      setCallId(id);
      setModel(model);
      setProgress(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not transcribe the recording.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          Add call recording
        </button>
        {recorder.supported && (
          <button
            type="button"
            className="btn hidden md:inline-flex"
            disabled={!aiEnabled || recorder.busy}
            onClick={() => recorder.start()}
          >
            <Mic size={16} strokeWidth={1.75} /> Record a call
          </button>
        )}
      </div>
      {recorder.supported && (
        <p className="hidden md:block text-xs text-ink-2">Record a call: choose the Meet tab and tick &lsquo;Share tab audio&rsquo;. Your mic is recorded too.</p>
      )}
      {!aiEnabled && <p className="text-sm text-ink-2">{NO_KEY_LINE}</p>}

      {open && (
        <div className="grid gap-2">
          <input
            type="file"
            accept="audio/*,.m4a,.mp3,.ogg,.opus,.wav,.webm,.aac"
            aria-label="Call recording"
            className="field w-full min-w-0 text-sm"
            disabled={busy}
            onChange={(e) => pick(e.target.files?.[0])}
          />
          <fieldset className="grid gap-1" disabled={busy}>
            <legend className="text-sm text-ink-2 mb-1">Who was on the call</legend>
            {people.map((p) => (
              <label key={p.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={who.includes(p.id)}
                  onChange={(e) => setWho((w) => (e.target.checked ? [...w, p.id] : w.filter((x) => x !== p.id)))}
                  style={{ accentColor: "var(--dot)" }}
                />
                {p.name}
              </label>
            ))}
          </fieldset>
          <label className="grid gap-1 text-sm text-ink-2 w-fit">
            Time of the call
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="field text-ink" disabled={busy} />
          </label>
          <p className="text-xs text-ink-2">The recording stays on your computer; only the transcript is saved.</p>
          <div className="flex gap-2">
            <button type="button" className="btn btn-primary" disabled={!aiEnabled || !file || busy || !who.length} onClick={go}>
              Transcribe
            </button>
            {busy && (
              <button type="button" className="btn" onClick={() => ctl.current?.abort()}>
                Cancel
              </button>
            )}
          </div>
          {progress && <p className="text-sm text-ink-2">{progress}</p>}
          {error && <p className="text-sm text-overdue">{error}</p>}
          {callId && (
            <div>
              <p className="text-sm">Transcript saved.</p>
              <ModelLine models={{ transcribed: model || undefined }} />
              <FindCallTasks callId={callId} people={people} aiEnabled={aiEnabled} auto />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
