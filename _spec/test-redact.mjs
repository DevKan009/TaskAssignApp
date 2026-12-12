import { redact } from "../src/lib/ai/redact.ts";

const samples = [
  "cpanel login: tilted_admin password: Tilt@2026#x",
  "mail me at kanha.agrawal@gmail.com when done",
  "open https://cpanel.tiltedmedia.in:2083/login to check hosting",
  "Kal tak reel ka final cut bhej dena, client ko dikhana hai",
  "otp is 482913, don't share",
  "key hai aB3$kLm9!zQ2xYw7 use it for the api",
];
for (const s of samples) console.log(JSON.stringify(s), "\n  ->", JSON.stringify(redact(s)));

// Ordinary words must survive; real secrets must not.
const keep = [
  "login is not working",
  "the pin is on the map",
  "invoice INV-2026/12-0042 is pending",
  "meeting at 2026-12-12T10:30 sharp",
  "PO#2026-0042 and PO-88/12 are due",
  "login:\nHello team",
];
const hide = [
  ["pin: 1234", "1234"],
  ["cpanel password is sunshine", "sunshine"],
  ["password hai tilted", "tilted"],
  ["otp is 482913", "482913"],
  ["password is Tilt@2026", "Tilt@2026"],
  ["password hai abc123", "abc123"],
  ["cpanel login: tilted_admin password: Tilt@2026#x", "Tilt@2026#x"],
  ["key sk-9fG3hT7kLm2QxZ8vB", "sk-9fG3hT7kLm2QxZ8vB"],
];
let bad = 0;
for (const s of keep) {
  if (redact(s) !== s) {
    bad++;
    console.log("FAIL keep:", JSON.stringify(s), "->", JSON.stringify(redact(s)));
  }
}
for (const [s, secret] of hide) {
  if (redact(s).includes(secret)) {
    bad++;
    console.log("FAIL hide:", JSON.stringify(s), "->", JSON.stringify(redact(s)));
  }
}
console.log(bad ? `${bad} redact checks failed` : "redact checks ok");
