import { z } from "zod";
import type { Extracted } from "./gemini";

// The model's JSON is untrusted: check each item on its own and drop the bad ones, so one malformed item
// cannot crash a run after earlier chunks have already added tasks.
const text = z.preprocess((v) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : ""), z.string());
const createItem = z.object({
  title: z.string().trim().min(1),
  notes: text,
  assignee_name: text,
  due_date: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : null), z.string().nullable()),
  evidence: text,
  evidence_at: text,
});
const completeItem = z.object({
  task_id: z.preprocess((v) => (typeof v === "string" && v.trim() ? Number(v) : v), z.number().int().positive()),
  evidence: text,
  evidence_at: text,
});

function keep<T>(list: unknown, schema: z.ZodType<T>): T[] {
  if (!Array.isArray(list)) return [];
  return list.flatMap((item) => {
    const r = schema.safeParse(item);
    return r.success ? [r.data] : [];
  });
}

export function toExtracted(raw: Record<string, unknown>): Extracted {
  return { create: keep(raw?.create, createItem), complete: keep(raw?.complete, completeItem) };
}
