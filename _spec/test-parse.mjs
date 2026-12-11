// Prints counts only. Uses the same parse + classify code as the import UI.
import { readFileSync } from "node:fs";
import { parseChat } from "../src/lib/chat/parse.ts";

const path =
  "C:/Users/kanha/Downloads/TempClaudeCalenderVisualisation/WhatsApp Chat with Aryan Sir 33 Tilted/WhatsApp Chat with Aryan Sir 33 Tilted.txt";
const msgs = await parseChat(readFileSync(path, "utf8"), 1);
const counts = {};
for (const m of msgs) counts[m.kind] = (counts[m.kind] ?? 0) + 1;
const real = msgs.filter((m) => m.kind !== "system");
console.log("total", msgs.length, "unique ids", new Set(msgs.map((m) => m.id)).size);
console.log("per kind", counts);
console.log("first", msgs[0].date, "last", msgs.at(-1).date);
console.log("first non-system", real[0].date);
console.log("authors", [...new Set(msgs.map((m) => m.author))]);
