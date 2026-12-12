"use client";
import { createCallRecordingAction, discardCallAction } from "@/lib/chatActions";
import { toSpeechChunks } from "./chunks";

/** IST wall-clock ISO string, e.g. 2026-12-11T15:16:00+05:30 */
export function istWall(d: Date): string {
  return new Date(d.getTime() + 5.5 * 3600 * 1000).toISOString().slice(0, 19) + "+05:30";
}

export type PipelineArgs = {
  blob: Blob;
  filename: string | null;
  at: string;
  participants: string[];
  author: string;
  signal: AbortSignal;
  onProgress: (text: string) => void;
};

/** Decode, chunk, create the call row, then upload chunks one at a time. Returns the call id. */
/** Returns the call id and the speech-to-text model(s) that did the work. */
export async function runCallPipeline(a: PipelineArgs): Promise<{ id: string; model: string }> {
  a.onProgress("Preparing the recording…");
  const { chunks, durationSec } = await toSpeechChunks(a.blob);
  if (a.signal.aborted) throw new Error("Cancelled.");
  const id = `call-${crypto.randomUUID()}`;
  const created = await createCallRecordingAction({
    id,
    at: a.at,
    author: a.author,
    minutes: Math.max(1, Math.round(durationSec / 60)),
    filename: a.filename,
  });
  if ("error" in created) throw new Error(created.error);

  let tail: string[] = [];
  const used = new Set<string>();
  try {
    for (let i = 0; i < chunks.length; i++) {
      if (a.signal.aborted) throw new Error("Cancelled.");
      a.onProgress(`Transcribing part ${i + 1} of ${chunks.length}${used.size ? ` · ${[...used].join(", ")}` : ""}`);
      const fd = new FormData();
      fd.set("wav", chunks[i], `part-${i}.wav`);
      fd.set("callId", id);
      fd.set("index", String(i));
      fd.set("total", String(chunks.length));
      fd.set("participants", JSON.stringify(a.participants));
      fd.set("previousTail", tail.join("\n"));
      // A rate limit or server hiccup on one part should not throw away the parts already done: try that part again.
      let res: Response | null = null;
      let data: { error?: string; model?: string; lines: string[] } | null = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          res = await fetch("/api/ai/call-chunk", { method: "POST", body: fd, signal: a.signal });
          data = await res.json().catch(() => null);
        } catch (e) {
          if (a.signal.aborted || attempt === 2) throw e;
          res = null;
        }
        if (res?.ok || (res && res.status !== 429 && res.status < 500)) break;
        if (attempt < 2) await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
      }
      if (!res?.ok || !data) throw new Error(data?.error ?? "Transcription failed. Try again.");
      if (data.model) used.add(data.model);
      tail = [...tail, ...(data.lines as string[])].slice(-6);
    }
  } catch (e) {
    // Cancelled or failed: remove the half-written call, so a retry starts clean instead of leaving a second copy.
    try {
      await discardCallAction(id);
    } catch {
      // the original error is the one worth showing
    }
    throw a.signal.aborted ? new Error("Cancelled.") : e;
  }
  return { id, model: [...used].join(", ") };
}
