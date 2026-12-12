import { similar } from "../src/lib/suggestions.ts";
const cases = [
  ["Send invoice to client", "Send invoice to vendor", false],
  ["Send invoice to client", "Invoice the client", true],
  ["Share final reel cut with client", "Send final reel cut to client", true],
  ["Call Ravi", "Call Ravi tomorrow", true],
  ["Post Instagram reel", "Update website banner", false],
];
let bad = 0;
for (const [a, b, want] of cases) if (similar(a, b) !== want) {
  bad++;
  console.log("FAIL", a, "|", b, "want", want);
}
console.log(bad ? `${bad} similar checks failed` : "similar checks ok");
