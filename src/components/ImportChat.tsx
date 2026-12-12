"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { importBatchAction, startImportAction } from "@/lib/chatActions";
import { chatNameFromFilename, parseChat, type ParsedMessage } from "@/lib/chat/parse";
import { readChatFile, type ChatFile } from "@/lib/chat/zip";
import { NO_KEY_LINE } from "./ExtractSummary";

type Preview = {
  filename: string;
  chatName: string;
  first: string;
  last: string;
  total: number;
  fresh: ParsedMessage[];
  voice: number;
  /** Voice notes imported earlier that still have no transcript (their audio is in this file). */
  pending: ParsedMessage[];
};

const MAX_VOICE = 4 * 1024 * 1024;

export function ImportChat({ ownerId, aiEnabled }: { ownerId: number; aiEnabled: boolean }) {
  const router = useRouter();
  const chat = useRef<ChatFile | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ added: number } | null>(null);
  // Voice notes this screen can transcribe now: already imported, audio available in the chosen file.
  const [voiceList, setVoiceList] = useState<ParsedMessage[]>([]);
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(0); // how many of voiceList are transcribed
  const transcribed = useRef<Set<string>>(new Set()); // message ids finished, so a retry resumes instead of restarting
  const [progress, setProgress] = useState<{ n: number; of: number; skipped: number } | null>(null);
  const [tError, setTError] = useState<string | null>(null);
  const [voiceModels, setVoiceModels] = useState<string[]>([]);

  async function onFile(file: File | undefined) {
    setError(null);
    setDone(null);
    setPreview(null);
    setProgress(null);
    setTError(null);
    setVoiceList([]);
    transcribed.current = new Set();
    setFinished(0);
    if (!file) return;
    setBusy("Reading the file…");
    try {
      chat.current = await readChatFile(file);
      const msgs = await parseChat(chat.current.text, ownerId);
      if (!msgs.length) throw new Error("No messages found in that file. Export the chat from WhatsApp and try again.");
      const known = new Set<string>();
      const untranscribed = new Set<string>();
      for (let i = 0; i < msgs.length; i += 5000) {
        const res = await fetch("/api/messages/known", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ids: msgs.slice(i, i + 5000).map((m) => m.id) }),
        });
        if (!res.ok) throw new Error("Could not check which messages are new. Try again.");
        const data = await res.json();
        data.known.forEach((id: string) => known.add(id));
        (data.untranscribed ?? []).forEach((id: string) => untranscribed.add(id));
      }
      const files = chat.current.voiceFiles;
      const hasAudio = (m: ParsedMessage) => m.kind === "voice" && !!m.attachment && files.has(m.attachment);
      const pending = msgs.filter((m) => untranscribed.has(m.id) && hasAudio(m));
      setVoiceList(pending);
      setPreview({
        filename: file.name,
        chatName: chatNameFromFilename(file.name),
        first: msgs[0].date,
        last: msgs[msgs.length - 1].date,
        total: msgs.length,
        fresh: msgs.filter((m) => !known.has(m.id)),
        voice: msgs.filter((m) => m.kind === "voice").length,
        pending,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read that file.");
    } finally {
      setBusy(null);
    }
  }

  async function doImport() {
    if (!preview) return;
    setError(null);
    setBusy("Importing…");
    try {
      const start = await startImportAction({
        filename: preview.filename,
        chat_name: preview.chatName,
        first_at: preview.first,
        last_at: preview.last,
      });
      if ("error" in start) throw new Error(start.error);
      let added = 0;
      for (let i = 0; i < preview.fresh.length; i += 500) {
        setBusy(`Importing… ${Math.min(i + 500, preview.fresh.length)} of ${preview.fresh.length}`);
        const r = await importBatchAction(start.importId, preview.fresh.slice(i, i + 500));
        if ("error" in r) throw new Error(r.error);
        added += r.added;
      }
      const files = chat.current?.voiceFiles ?? new Map();
      const fresh = preview.fresh.filter((m) => m.kind === "voice" && m.attachment && files.has(m.attachment));
      setVoiceList([...preview.pending, ...fresh]);
      setDone({ added });
      setPreview(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function transcribeAll() {
    if (running || !voiceList.length) return;
    setTError(null);
    setRunning(true);
    let skipped = 0;
    const total = voiceList.length;
    try {
      for (let i = 0; i < total; i++) {
        setProgress({ n: i, of: total, skipped });
        const m = voiceList[i];
        if (transcribed.current.has(m.id)) continue; // finished on an earlier try
        const blob = await chat.current!.voiceFiles.get(m.attachment!)!();
        if (blob.size > MAX_VOICE) {
          skipped++;
          transcribed.current.add(m.id); // nothing more to do for this one
          setFinished(transcribed.current.size);
          continue;
        }
        const fd = new FormData();
        fd.set("file", new File([blob], m.attachment!));
        fd.set("messageId", m.id);
        const res = await fetch("/api/ai/transcribe", { method: "POST", body: fd });
        const data = await res.json().catch(() => null);
        if (data?.model) setVoiceModels((v) => (v.includes(data.model) ? v : [...v, data.model]));
        if (!res.ok) {
          setTError(data?.error ?? "Transcription failed. Try again.");
          return;
        }
        transcribed.current.add(m.id);
        setFinished(transcribed.current.size);
      }
      setProgress({ n: total, of: total, skipped });
      router.refresh();
    } catch (e) {
      setTError(e instanceof Error ? e.message : "Transcription stopped. Try again.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="grid gap-3 min-w-0">
      <input
        type="file"
        accept=".txt,.zip"
        aria-label="WhatsApp export (.txt or .zip)"
        className="field w-full min-w-0 text-sm"
        disabled={!!busy}
        onChange={(e) => onFile(e.target.files?.[0])}
      />
      {busy && <p className="text-sm text-ink-2">{busy}</p>}
      {error && <p className="text-sm text-overdue">{error}</p>}
      {preview && (
        <div className="grid gap-2 text-sm">
          <p className="font-medium">{preview.chatName}</p>
          <p className="text-ink-2">
            {preview.first} to {preview.last} · {preview.total} messages · {preview.fresh.length} new · {preview.voice} voice notes
          </p>
          <div>
            <button type="button" className="btn btn-primary" disabled={!!busy || preview.fresh.length === 0} onClick={doImport}>
              Import {preview.fresh.length} new messages
            </button>
          </div>
        </div>
      )}
      {done && <p className="text-sm">Imported {done.added} messages.</p>}
      {voiceList.length - finished > 0 && (
        <div className="grid gap-1 text-sm">
          <div>
            <button type="button" className="btn" disabled={!aiEnabled || running || !!busy} onClick={transcribeAll}>
              {finished > 0 && !running ? "Resume transcribing" : "Transcribe"} {voiceList.length - finished} voice notes
            </button>
          </div>
          {!aiEnabled && <p className="text-ink-2">{NO_KEY_LINE}</p>}
          {progress && (
            <p className="text-ink-2">
              {Math.min(progress.n + (running ? 1 : 0), progress.of)} of {progress.of}
              {progress.skipped > 0 && ` · ${progress.skipped} skipped (over 4 MB)`}
            </p>
          )}
          {voiceModels.length > 0 && <p className="text-xs text-ink-2">Speech to text: {voiceModels.join(", ")}</p>}
          {tError && <p className="text-overdue">{tError}</p>}
        </div>
      )}
    </div>
  );
}
