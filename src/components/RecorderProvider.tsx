"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { istWall, runCallPipeline } from "@/lib/audio/callPipeline";
import type { Person } from "@/lib/types";

type Phase = "idle" | "recording" | "processing" | "done" | "error";
type Ctx = {
  supported: boolean;
  phase: Phase;
  start: () => Promise<void>;
  /** Shown near the Record button while a recording or its transcription is running. */
  busy: boolean;
};

const RecorderCtx = createContext<Ctx>({ supported: false, phase: "idle", start: async () => {}, busy: false });
export const useRecorder = () => useContext(RecorderCtx);

const MAX_SEC = 45 * 60;
const TYPES = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus"];
const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

export function RecorderProvider({ me, people, children }: { me: Person; people: Person[]; children: React.ReactNode }) {
  const router = useRouter();
  const supported = useSyncExternalStore(
    () => () => {},
    () => !!navigator.mediaDevices?.getDisplayMedia && typeof MediaRecorder !== "undefined",
    () => false,
  );
  const [phase, setPhase] = useState<Phase>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [doneText, setDoneText] = useState("Call saved to the Log.");
  const [doneModels, setDoneModels] = useState("");
  const rec = useRef<MediaRecorder | null>(null);
  const cleanup = useRef<(() => void) | null>(null);
  const abort = useRef<AbortController | null>(null);
  const startedAt = useRef<Date>(new Date());
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (phase !== "recording" && phase !== "processing") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [phase]);

  const finish = useCallback(
    async (blob: Blob) => {
      setPhase("processing");
      abort.current = new AbortController();
      const employers = people.filter((p) => p.role === "employer");
      const names = [...new Set([me, ...employers].map((p) => p.name))];
      const other = [me, ...employers].find((p) => p.id !== me.id) ?? me;
      try {
        const { id, model } = await runCallPipeline({
          blob,
          filename: null,
          at: istWall(startedAt.current),
          participants: names,
          author: other.name,
          signal: abort.current.signal,
          onProgress: setProgress,
        });
        // Transcript is saved; now a text model extracts the tasks and adds them.
        setProgress("Extracting tasks from the call…");
        let summary = "Call saved to the Log.";
        try {
          const res = await fetch("/api/ai/extract", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ callId: id }),
            signal: abort.current.signal,
          });
          const data = await res.json();
          const n = data.tasks?.length ?? 0;
          summary = res.ok
            ? `Call saved. ${n ? `Added ${n} ${n === 1 ? "task" : "tasks"}.` : "No new tasks."}`
            : `Call saved. ${data.error ?? "Could not extract tasks."}`;
          const used = [model && `Speech to text: ${model}`, data.models?.extracted && `Tasks: ${data.models.extracted}`].filter(Boolean);
          setDoneModels(used.join(" · "));
        } catch {
          summary = "Call saved. Could not extract tasks; open it in the Log and try again.";
        }
        setDoneText(summary);
        setPhase("done");
        setProgress(null);
        router.refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not transcribe the call.");
        setPhase("error");
      }
    },
    [me, people, router],
  );

  const stop = useCallback(() => {
    if (rec.current && rec.current.state !== "inactive") rec.current.stop();
  }, []);

  const start = useCallback(async () => {
    setError(null);
    setNote(null);
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      display.getVideoTracks().forEach((t) => t.stop());
      const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true } });
      const ctx = new AudioContext();
      const dest = ctx.createMediaStreamDestination();
      ctx.createMediaStreamSource(mic).connect(dest);
      if (display.getAudioTracks().length) ctx.createMediaStreamSource(new MediaStream(display.getAudioTracks())).connect(dest);
      else setNote("No tab audio — only your mic is being recorded.");
      const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(dest.stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 24000 });
      const parts: Blob[] = [];
      r.ondataavailable = (e) => e.data.size && parts.push(e.data);
      r.onstop = () => {
        cleanup.current?.();
        const blob = new Blob(parts, { type: r.mimeType || "audio/webm" });
        void finish(blob);
      };
      cleanup.current = () => {
        if (tick.current) clearInterval(tick.current);
        mic.getTracks().forEach((t) => t.stop());
        display.getTracks().forEach((t) => t.stop());
        void ctx.close();
      };
      display.getAudioTracks()[0]?.addEventListener("ended", () => stop());
      startedAt.current = new Date();
      rec.current = r;
      r.start(5000);
      setElapsed(0);
      setPhase("recording");
      tick.current = setInterval(() => {
        setElapsed((s) => {
          if (s + 1 >= MAX_SEC) stop();
          return s + 1;
        });
      }, 1000);
    } catch (e) {
      cleanup.current?.();
      setError(e instanceof Error && e.name === "NotAllowedError" ? "Recording was not allowed. Try again and choose a tab to share." : "Could not start recording.");
      setPhase("error");
    }
  }, [finish, stop]);

  const visible = phase !== "idle";
  return (
    <RecorderCtx.Provider value={{ supported, phase, start, busy: phase === "recording" || phase === "processing" }}>
      {children}
      {visible && (
        <div
          role="status"
          className="hidden md:flex fixed bottom-4 right-4 z-50 items-center gap-3 rounded-panel bg-shell text-shell-ink px-4 py-2.5 text-sm max-w-md"
        >
          {phase === "recording" && (
            <>
              <span className="w-2 h-2 rounded-full bg-dot animate-pulse" aria-hidden />
              <span>{mmss(elapsed)}</span>
              {note && <span className="text-shell-ink/70">{note}</span>}
              <button type="button" onClick={stop} className="ml-1 rounded-md border border-shell-ink/40 px-3 py-1 hover:bg-white/10">
                Stop
              </button>
            </>
          )}
          {phase === "processing" && (
            <>
              <span>{progress ?? "Working…"}</span>
              <button type="button" onClick={() => abort.current?.abort()} className="rounded-md border border-shell-ink/40 px-3 py-1 hover:bg-white/10">
                Cancel
              </button>
            </>
          )}
          {phase === "done" && (
            <>
              <span>{doneText}</span>
              {doneModels && <span className="text-shell-ink/70 text-xs">{doneModels}</span>}
              <Link href="/inbox#added" onClick={() => setPhase("idle")} className="underline underline-offset-2">
                See tasks
              </Link>
              <button type="button" onClick={() => setPhase("idle")} className="rounded-md border border-shell-ink/40 px-3 py-1 hover:bg-white/10">
                Dismiss
              </button>
            </>
          )}
          {phase === "error" && (
            <>
              <span>{error}</span>
              <button type="button" onClick={() => setPhase("idle")} className="rounded-md border border-shell-ink/40 px-3 py-1 hover:bg-white/10">
                Dismiss
              </button>
            </>
          )}
        </div>
      )}
    </RecorderCtx.Provider>
  );
}
