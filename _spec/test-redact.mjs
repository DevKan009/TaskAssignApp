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
