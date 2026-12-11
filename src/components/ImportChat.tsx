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
};

const MAX_VOICE = 4 * 1024 * 1024;

export function ImportChat({ ownerId, aiEnabled }: { ownerId: number; aiEnabled: boolean }) {
  const router = useRouter();
  const chat = useRef<ChatFile | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ added: number; voiceIds: ParsedMessage[] } | null>(null);
  const [progress, setProgress] = useState<{ n: number; of: number; skipped: number } | null>(null);
  const [tError, setTError] = useState<string | null>(null);
  const [voiceModels, setVoiceModels] = useState<string[]>([]);

  async function onFile(file: File | undefined) {
    setError(null);
    setDone(null);
    setPreview(null);
    setProgress(null);
    if (!file) return;
    setBusy("Reading the file…");
    try {
      chat.current = await readChatFile(file);
      const msgs = await parseChat(chat.current.text, ownerId);
      if (!msgs.length) throw new Error("No messages found in that file. Export the chat from WhatsApp and try again.");
      const known = new Set<string>();
      for (let i = 0; i < msgs.length; i += 5000) {
        const res = await fetch("/api/messages/known", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ids: msgs.slice(i, i + 5000).map((m) => m.id) }),
        });
        if (!res.ok) throw new Error("Could not check which messages are new. Try again.");
        (await res.json()).known.forEach((id: string) => known.add(id));
      }
      setPreview({
        filename: file.name,
        chatName: chatNameFromFilename(file.name),
        first: msgs[0].date,
        last: msgs[msgs.length - 1].date,
        total: msgs.length,
        fresh: msgs.filter((m) => !known.has(m.id)),
        voice: msgs.filter((m) => m.kind === "voice").length,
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
      setDone({ added, voiceIds: preview.fresh.filter((m) => m.kind === "voice" && m.attachment && files.has(m.attachment)) });
      setPreview(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed. Try again.");
    } finally {
      setBusy(null);
    }
  }

  async function transcribeAll() {
    if (!done) return;
    setTError(null);
    let skipped = 0;
    for (let i = 0; i < done.voiceIds.length; i++) {
      setProgress({ n: i, of: done.voiceIds.length, skipped });
      const m = done.voiceIds[i];
      const blob = await chat.current!.voiceFiles.get(m.attachment!)!();
      if (blob.size > MAX_VOICE) {
        skipped++;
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
        setProgress({ n: i, of: done.voiceIds.length, skipped });
        return;
      }
    }
    setProgress({ n: done.voiceIds.length, of: done.voiceIds.length, skipped });
    router.refresh();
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
      {done && (
        <div className="grid gap-2 text-sm">
          <p>Imported {done.added} messages.</p>
          {done.voiceIds.length > 0 && (
            <div className="grid gap-1">
              <div>
                <button
                  type="button"
                  className="btn"
                  disabled={!aiEnabled || (!!progress && progress.n < progress.of && !tError)}
                  onClick={transcribeAll}
                >
                  Transcribe {done.voiceIds.length} voice notes
                </button>
              </div>
              {!aiEnabled && <p className="text-ink-2">{NO_KEY_LINE}</p>}
              {progress && (
                <p className="text-ink-2">
                  {Math.min(progress.n + (progress.n < progress.of && !tError ? 1 : 0), progress.of)} of {progress.of}
                  {progress.skipped > 0 && ` · ${progress.skipped} skipped (over 4 MB)`}
                </p>
              )}
              {voiceModels.length > 0 && <p className="text-xs text-ink-2">Speech to text: {voiceModels.join(", ")}</p>}
              {tError && <p className="text-overdue">{tError}</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
