"use client";

import { useRouter } from "next/navigation";
import type { Person } from "@/lib/types";

/** Updates ?who= and keeps the other query params. */
export function PersonSelect({
  people,
  value,
  basePath,
  params,
}: {
  people: Person[];
  value: string;
  basePath: string;
  params: Record<string, string>;
}) {
  const router = useRouter();
  return (
    <label className="inline-flex items-center gap-2 text-sm text-ink-2">
      <span>Showing</span>
      <select
        className="field text-ink"
        value={value}
        onChange={(e) => {
          const q = new URLSearchParams({ ...params, who: e.target.value });
          router.push(`${basePath}?${q.toString()}`);
        }}
      >
        <option value="all">Everyone</option>
        {people.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>
    </label>
  );
}
