// Pure model-name matching, kept apart from gemini.ts so it can be tested without the API.
export type ModelRef = { id: string; label: string };
export type Catalog = { id: string; label: string; actions: string[] }[];

export const slug = (s: string) => s.toLowerCase().trim().replace(/^models\//, "").replace(/[^a-z0-9.]+/g, "-").replace(/^-|-$/g, "");

// Variants that are a different kind of model, not a version of the one asked for.
const VARIANT = /(^|-)(image|tts|lite|live|embed\w*)(-|$)/;

/** A name that starts with the entry, at a word boundary, and whose extra part is not a different kind of model. */
function prefixHit(cat: Catalog, s: string): Catalog[number] | undefined {
  const rest = (name: string) => (name.startsWith(s) && (name.length === s.length || name[s.length] === "-") ? name.slice(s.length) : null);
  return cat
    .filter((m) => {
      const r = rest(m.id) ?? rest(slug(m.label));
      return r !== null && !VARIANT.test(r);
    })
    .sort((a, b) => a.id.length - b.id.length)[0];
}

/** Map chain entries to real model ids. Unknown entries are dropped when the list is available. */
export function resolveModels(entries: string[], cat: Catalog): ModelRef[] {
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
      prefixHit(usable, s);
    if (hit && !out.some((o) => o.id === hit.id)) out.push({ id: hit.id, label: hit.label });
    // An exact API id (no spaces) the list does not show is still tried; a wrong one costs one 404.
    else if (!hit && !/\s/.test(e) && !out.some((o) => o.id === e)) out.push({ id: e, label: e });
  }
  return out;
}
