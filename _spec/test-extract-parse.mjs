import { normAt } from "../src/lib/suggestions.ts";
import { toExtracted } from "../src/lib/ai/extracted.ts";
const eq = (label, got, want) => console.log(got === want ? "ok  " : "FAIL", label, got === want ? "" : `got ${got} want ${want}`);
eq("day-first with time", normAt("10/12/2026 14:30", "2026-01-01"), "2026-12-10T14:30:00+05:30");
eq("dashes no time", normAt("05-03-2026", "2026-01-01"), "2026-03-05T12:00:00+05:30");
eq("iso", normAt("2026-12-10 14:30", "2026-01-01"), "2026-12-10T14:30:00+05:30");
eq("garbage falls back", normAt("tomorrow", "2026-01-01"), "2026-01-01T12:00:00+05:30");
const ex = toExtracted({
  create: [{ title: "Send quote", notes: null, due_date: 5 }, { title: 12 }, null, "x", { title: "  " }, { title: "Ok", notes: "n", assignee_name: "Kanha", due_date: "2026-12-12", evidence: "e", evidence_at: "2026-12-10 10:00" }],
  complete: [{ task_id: "12", evidence: "done" }, { task_id: "abc" }, { task_id: 0 }, { task_id: 7 }],
});
eq("create kept", ex.create.length, 2);
eq("bad due_date -> null", ex.create[0].due_date, null);
eq("complete kept", ex.complete.map((c) => c.task_id).join(","), "12,7");
eq("non-array", toExtracted({ create: "no" }).create.length, 0);
eq("pm time", normAt("10/12/2026 2:30 PM", "2026-01-01"), "2026-12-10T14:30:00+05:30");
eq("bad minutes fall back", normAt("10/12/2026 14:75", "2026-01-01"), "2026-01-01T12:00:00+05:30");
