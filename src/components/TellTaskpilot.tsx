"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Mic, Square } from "lucide-react";
import type { Person } from "@/lib/types";
import { ExtractSummary, NO_KEY_LINE, type ExtractResponse } from "./ExtractSummary";

const MAX_BYTES = 4 * 1024 * 1024;
const TYPES = ["audio/ogg;codecs=opus", "audio/mp4", "audio/webm;codecs=opus", "audio/webm"];

export function TellTaskpilot({
  aiEnabled,
  people,
  date,
  inline,
}: {
  aiEnabled: boolean;
  people: Person[];
  date?: string;
  /** Day panel: a smaller box, and a link to Inbox where the added tasks are listed. */
  inline?: boolean;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [audio, setAudio] = useState<{ blob: Blob; mime: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ExtractResponse | null>(null);
  const [pending, start] = useTransition();
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const bytes = useRef(0);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(
    () => () => {
      if (tick.current) clearInterval(tick.current);
      rec.current?.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  async function startRec() {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
      const r = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      chunks.current = [];
      bytes.current = 0;
      r.ondataavailable = (e) => {
        chunks.current.push(e.data);
        bytes.current += e.data.size;
        if (bytes.current > MAX_BYTES * 0.9 && r.state === "recording") r.stop();
      };
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (tick.current) clearInterval(tick.current);
        setRecording(false);
        const mime = r.mimeType || type || "audio/webm";
        setAudio({ blob: new Blob(chunks.current, { type: mime }), mime: mime.split(";")[0] });
      };
      r.start(1000);
      rec.current = r;
      setAudio(null);
      setSeconds(0);
      setRecording(true);
      tick.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch {
      setError("Could not use the microphone. Allow microphone access and try again.");
    }
  }

  function submit() {
    setError(null);
    setResult(null);
    const fd = new FormData();
    if (date) fd.set("date", date);
    if (audio) {
      if (audio.blob.size > MAX_BYTES) return setError("That recording is over 4 MB. Record a shorter one.");
      fd.set("audio", audio.blob, "recording");
      fd.set("mime", audio.mime);
    } else fd.set("text", text);
    start(async () => {
      try {
        const res = await fetch("/api/ai/capture", { method: "POST", body: fd });
        const data = await res.json();
        if (!res.ok) return setError(data.error ?? "Could not extract tasks. Try again.");
        setResult(data);
        setText("");
        setAudio(null);
        router.refresh();
      } catch {
        setError("Could not reach the server. Check your connection and try again.");
      }
    });
  }

  return (
    <div className="grid gap-2">
      <textarea
        className="field"
        rows={inline ? 2 : 3}
        placeholder="Paste or type what you were told…"
        aria-label="What you were told"
        value={text}
        disabled={!aiEnabled || recording}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="flex flex-wrap items-center gap-2">
        {recording ? (
          <button type="button" className="btn" onClick={() => rec.current?.stop()}>
            <Square size={16} strokeWidth={1.75} /> Stop · {seconds}s
          </button>
        ) : (
          <button type="button" className="btn" disabled={!aiEnabled || pending} onClick={startRec}>
            <Mic size={16} strokeWidth={1.75} /> {audio ? "Record again" : "Record"}
          </button>
        )}
        {audio && !recording && <span className="text-sm text-ink-2">Recording ready, {seconds}s</span>}
        <button
          type="button"
          className="btn btn-primary"
          disabled={!aiEnabled || pending || recording || (!audio && !text.trim())}
          onClick={submit}
        >
          Extract and add tasks
        </button>
      </div>
      {!aiEnabled && <p className="text-sm text-ink-2">{NO_KEY_LINE}</p>}
      {pending && <p className="text-sm text-ink-2">{audio ? "Transcribing, then extracting tasks…" : "Extracting and adding tasks…"}</p>}
      {error && <p className="text-sm text-overdue">{error}</p>}
      {result && <ExtractSummary key={result.tasks.map((t) => t.id).join() + result.completions.length} data={result} people={people} inboxLink={inline} />}
    </div>
  );
}
