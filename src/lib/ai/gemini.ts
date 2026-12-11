// The only module that talks to Gemini. All text is redacted before it leaves.
import { GoogleGenAI, Type } from "@google/genai";
import { CAPTURE_PROMPT, TRANSCRIBE_PROMPT, callPrompt, systemPrompt } from "./prompts";
import { redact } from "./redact";

export type ExtractCtx = {
  people: { name: string; role: "employer" | "employee" }[];
  openTasks: { id: number; title: string; assignee: string | null; due: string | null }[];
  doneTitles: string[];
  pending: { title: string | null; assignee_name: string | null; due_date: string | null }[];
  referenceDate: string; // YYYY-MM-DD
};

export type Extracted = {
  create: { title: string; notes: string; assignee_name: string; due_date: string | null; evidence: string; evidence_at: string }[];
  complete: { task_id: number; evidence: string; evidence_at: string }[];
};

/** A result plus the display name of the model that produced it. */
export type Run<T> = { result: T; model: string };

export const NO_KEY_MESSAGE = "AI task extraction is not switched on yet. Ask whoever runs Taskpilot.";
export const ENV_HINT = "Add GEMINI_API_KEY to .env.local to turn on AI.";
export const RATE_LIMIT_MESSAGE = "Every Gemini model hit its free-tier limit. Try again in a minute.";

export const aiEnabled = () => !!process.env.GEMINI_API_KEY;

// ---------- model chains (best first) ----------
// Entries are display names from AI Studio or exact API ids. They are matched against the
// key's model list at runtime, so a renamed or missing model is skipped instead of breaking.
const TEXT_DEFAULT = ["Gemini 4 Hydrogen", "Gemini 3.8 Flash", "Gemma 4 31B", "gemini-flash-latest"];
const AUDIO_DEFAULT = ["Gemini Transcribe 1", "Gemini 3.5 Transcribe", "Gemini 3.8 Flash", "gemini-flash-latest"];

const fromEnv = (v: string | undefined, d: string[]) => {
  const list = (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return list.length ? list : d;
};
/** The old single-model GEMINI_MODEL setting still works, as the last resort of both chains. */
const withLegacy = (list: string[]) => {
  const old = process.env.GEMINI_MODEL?.trim();
  return old && !list.includes(old) ? [...list, old] : list;
};
export const textChain = () => withLegacy(fromEnv(process.env.GEMINI_TEXT_MODELS, TEXT_DEFAULT));
export const audioChain = () => withLegacy(fromEnv(process.env.GEMINI_AUDIO_MODELS, AUDIO_DEFAULT));

type ModelRef = { id: string; label: string };
type Catalog = { id: string; label: string; actions: string[] }[];
type CatalogGlobal = typeof globalThis & { __taskpilotModels?: { at: number; list: Promise<Catalog> } };

const slug = (s: string) => s.toLowerCase().trim().replace(/^models\//, "").replace(/[^a-z0-9.]+/g, "-").replace(/^-|-$/g, "");

function client() {
  if (!process.env.GEMINI_API_KEY) throw new Error(NO_KEY_MESSAGE);
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
}

/** The key's model list, cached for an hour. Empty when listing fails. */
function catalog(): Promise<Catalog> {
  const g = globalThis as CatalogGlobal;
  if (g.__taskpilotModels && Date.now() - g.__taskpilotModels.at < 3_600_000) return g.__taskpilotModels.list;
  const list = (async () => {
    const out: Catalog = [];
    try {
      const pager = await client().models.list({ config: { pageSize: 200 } });
      for await (const m of pager) {
        const id = (m.name ?? "").replace(/^models\//, "");
        if (id) out.push({ id, label: m.displayName || id, actions: m.supportedActions ?? [] });
      }
    } catch {
      return [];
    }
    return out;
  })();
  g.__taskpilotModels = { at: Date.now(), list };
  return list;
}

/** Map chain entries to real model ids. Unknown entries are dropped when the list is available. */
export async function resolveChain(entries: string[], list?: Catalog): Promise<ModelRef[]> {
  const cat = list ?? (await catalog());
  const out: ModelRef[] = [];
  for (const e of entries) {
    const s = slug(e);
    if (!cat.length) {
      const id = /^gemma-/.test(s) && !/-it$/.test(s) ? `${s}-it` : s;
      if (!out.some((o) => o.id === id)) out.push({ id, label: e });
      continue;
    }
    const usable = cat.filter((m) => !m.actions.length || m.actions.includes("generateContent"));
    const hit =
      usable.find((m) => m.id === e || m.id === s) ??
      usable.find((m) => slug(m.label) === s) ??
      usable.find((m) => m.id === `${s}-it`) ??
      usable.find((m) => slug(m.label).startsWith(s) || m.id.startsWith(s));
    if (hit && !out.some((o) => o.id === hit.id)) out.push({ id: hit.id, label: hit.label });
    // An exact API id (no spaces) the list does not show is still tried; a wrong one costs one 404.
    else if (!hit && !/\s/.test(e) && !out.some((o) => o.id === e)) out.push({ id: e, label: e });
  }
  return out;
}

function statusOf(e: unknown): number | undefined {
  const s = (e as { status?: number })?.status;
  if (typeof s === "number") return s;
  const m = String(e instanceof Error ? e.message : e).match(/"code"\s*:\s*(\d{3})/);
  return m ? Number(m[1]) : undefined;
}

/** Bad key or no permission: no other model will do better. */
function fatal(e: unknown): boolean {
  const status = statusOf(e);
  const msg = e instanceof Error ? e.message : String(e);
  return status === 401 || status === 403 || /API key not valid|API_KEY_INVALID|PERMISSION_DENIED/i.test(msg) || msg === NO_KEY_MESSAGE;
}

/** Try each model in order; fall through on rate limits, missing models, unsupported features and bad output. */
export async function withFallback<T>(models: ModelRef[], fn: (m: ModelRef) => Promise<T>): Promise<Run<T>> {
  if (!models.length) throw new Error("None of the configured Gemini models are available for this API key.");
  let last: unknown;
  for (const m of models) {
    try {
      return { result: await fn(m), model: m.label };
    } catch (e) {
      last = e;
      if (fatal(e)) break;
      console.warn(`[taskpilot] ${m.id} failed (${statusOf(e) ?? "no status"}), trying the next model.`);
    }
  }
  throw friendly(last);
}

function friendly(e: unknown): Error {
  const msg = e instanceof Error ? e.message : String(e);
  if (msg === NO_KEY_MESSAGE) return e as Error;
  if (statusOf(e) === 429 || /429|RESOURCE_EXHAUSTED/i.test(msg)) return new Error(RATE_LIMIT_MESSAGE);
  if (fatal(e)) return new Error("Gemini rejected the API key. Check GEMINI_API_KEY.");
  return new Error("Gemini could not process that. Try again in a moment.");
}

const isGemma = (m: ModelRef) => m.id.startsWith("gemma");
const isTranscriber = (m: ModelRef) => /transcrib/i.test(m.id) || /transcrib/i.test(m.label);

const b64 = (audio: Uint8Array) => Buffer.from(audio).toString("base64");
/** Gemini wants a bare mime type: strip ";codecs=..." and map opus. */
export function geminiMime(mime: string): string {
  const base = mime.split(";")[0].trim().toLowerCase();
  return base === "audio/opus" ? "audio/ogg" : base;
}

/** Pull the first JSON object out of a reply that may be wrapped in prose or code fences. */
export function parseJson(text: string | undefined): Record<string, unknown> {
  const t = (text ?? "").trim();
  try {
    return JSON.parse(t);
  } catch {
    const a = t.indexOf("{");
    const b = t.lastIndexOf("}");
    if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
    throw new Error("Model reply was not JSON.");
  }
}

const SCHEMA = {
  type: Type.OBJECT,
  properties: {
    create: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          notes: { type: Type.STRING },
          assignee_name: { type: Type.STRING },
          due_date: { type: Type.STRING, nullable: true },
          evidence: { type: Type.STRING },
          evidence_at: { type: Type.STRING },
        },
        required: ["title", "assignee_name", "evidence", "evidence_at"],
      },
    },
    complete: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          task_id: { type: Type.INTEGER },
          evidence: { type: Type.STRING },
          evidence_at: { type: Type.STRING },
        },
        required: ["task_id", "evidence", "evidence_at"],
      },
    },
  },
  required: ["create", "complete"],
};

const SHAPE_HINT = `Reply with one JSON object and nothing else, shaped like:
{"create":[{"title":"","notes":"","assignee_name":"","due_date":"YYYY-MM-DD or null","evidence":"","evidence_at":"YYYY-MM-DD HH:mm"}],"complete":[{"task_id":0,"evidence":"","evidence_at":"YYYY-MM-DD HH:mm"}]}`;

function safeCtx(ctx: ExtractCtx): ExtractCtx {
  return {
    ...ctx,
    openTasks: ctx.openTasks.map((t) => ({ ...t, title: redact(t.title) })),
    doneTitles: ctx.doneTitles.map(redact),
    pending: ctx.pending.map((s) => ({ ...s, title: s.title ? redact(s.title) : s.title })),
  };
}

function toExtracted(raw: Record<string, unknown>): Extracted {
  return {
    create: Array.isArray(raw.create) ? (raw.create as Extracted["create"]) : [],
    complete: Array.isArray(raw.complete) ? (raw.complete as Extracted["complete"]) : [],
  };
}

/** Speech to text. `several` asks for speaker labels (laptop recordings); voice notes are one speaker. */
export async function transcribe(audio: Uint8Array, mime: string, several = false): Promise<Run<string>> {
  const models = (await resolveChain(audioChain())).filter((m) => !isGemma(m));
  const data = b64(audio);
  return withFallback(models, async (m) => {
    const res = await client().models.generateContent({
      model: m.id,
      contents: [{ role: "user", parts: [{ inlineData: { mimeType: geminiMime(mime), data } }, { text: several ? CAPTURE_PROMPT : TRANSCRIBE_PROMPT }] }],
    });
    return (res.text ?? "").trim();
  });
}

/** Text to tasks. Gemma takes no system instruction or JSON schema, so it gets both inline. */
export async function extractFromLines(lines: string[], ctx: ExtractCtx): Promise<Run<Extracted>> {
  const models = await resolveChain(textChain());
  const body = lines.map(redact).join("\n");
  const sys = systemPrompt(safeCtx(ctx));
  return withFallback(models, async (m) => {
    const res = isGemma(m)
      ? await client().models.generateContent({
          model: m.id,
          contents: [{ role: "user", parts: [{ text: `${sys}\n\n${SHAPE_HINT}\n\nChat:\n${body}` }] }],
        })
      : await client().models.generateContent({
          model: m.id,
          contents: [{ role: "user", parts: [{ text: body }] }],
          config: { systemInstruction: sys, responseMimeType: "application/json", responseSchema: SCHEMA },
        });
    return toExtracted(parseJson(res.text));
  });
}

export type CallCtx = { participants: string[]; previousTail: string[] };
export type CallLine = { speaker: string; text: string; offset_sec: number };

/** "[12] Aryan: text" or "[00:12] Aryan: text" lines, for models that cannot return JSON. */
export function parseCallLines(text: string): CallLine[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const m = l.match(/^\[?(?:(\d+):)?(\d+(?:\.\d+)?)\]?\s*([^:]{1,60}):\s*(.+)$/);
      if (!m) return { speaker: "Speaker", text: l, offset_sec: 0 };
      return { speaker: m[3].trim(), text: m[4].trim(), offset_sec: (m[1] ? Number(m[1]) * 60 : 0) + Number(m[2]) };
    });
}

/** One WAV chunk (16 kHz mono) of a call -> speaker-labelled lines. offset_sec is relative to this chunk. */
export async function transcribeCall(wav: Uint8Array, ctx: CallCtx): Promise<Run<CallLine[]>> {
  const models = (await resolveChain(audioChain())).filter((m) => !isGemma(m));
  const data = b64(wav);
  const prompt = callPrompt(ctx.participants, ctx.previousTail.map(redact));
  return withFallback(models, async (m) => {
    if (isTranscriber(m)) {
      const res = await client().models.generateContent({
        model: m.id,
        contents: [
          {
            role: "user",
            parts: [
              { inlineData: { mimeType: "audio/wav", data } },
              { text: `${prompt}\nInstead of JSON, write one line per turn as "[seconds] Speaker: text".` },
            ],
          },
        ],
      });
      return parseCallLines(res.text ?? "");
    }
    const res = await client().models.generateContent({
      model: m.id,
      contents: [{ role: "user", parts: [{ inlineData: { mimeType: "audio/wav", data } }, { text: prompt }] }],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            lines: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: { speaker: { type: Type.STRING }, text: { type: Type.STRING }, offset_sec: { type: Type.NUMBER } },
                required: ["speaker", "text", "offset_sec"],
              },
            },
          },
          required: ["lines"],
        },
      },
    });
    const raw = parseJson(res.text);
    return Array.isArray(raw.lines) ? (raw.lines as CallLine[]) : [];
  });
}
