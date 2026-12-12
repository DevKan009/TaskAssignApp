// Redaction applied to every string before it goes to Gemini. Dependency-free.
const KEYWORDS = "password|passwd|pass|pwd|otp|pin|username|user name|login|cpanel";
// Keyword, a separator, then a value on the same line. "pin: 1234" always hides the value; the wordier forms
// ("pin is ...", "pin - ...") only when the value looks like a secret, so "login is not working" stays readable.
const CRED_RE = new RegExp(String.raw`\b(?:${KEYWORDS})\b[ \t]*(?:([:=])|(-|\bis\b|\bhai\b))[ \t]*(\S+)`, "gi");
// A password or OTP is hidden whatever follows "is"; everyday words (pin, pass, login, username) need the shape check.
const ALWAYS = /^(?:password|passwd|pwd|otp)$/i;
const looksSecret = (v: string) => /\d/.test(v) || /[^A-Za-z]/.test(v.replace(/[.,;!?)\]'"]+$/, ""));
const MEDIA_FILE = /\.(jpe?g|png|gif|webp|mp4|mov|opus|m4a|ogg|mp3|aac|pdf|docx?|xlsx?|pptx?|zip|txt|vcf)$/i;
// Dates, timestamps and invoice / order numbers have the token-like shape but are not secrets.
const DATE_SHAPE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const ID_SHAPE = /^[A-Z]{2,}[-/#_]?\d[\d/_.-]*$/;

export function redact(input: string): string {
  let s = input;
  s = s.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]");
  s = s.replace(/\b(?:https?:\/\/|www\.)[^\s<>"')]+/gi, (url) => {
    try {
      return `[link: ${new URL(/^www\./i.test(url) ? "https://" + url : url).host}]`;
    } catch {
      return "[link]";
    }
  });
  s = s.replace(CRED_RE, (match, strong: string | undefined, _weak: string | undefined, value: string) =>
    strong || ALWAYS.test(match.match(/^[A-Za-z]+/)?.[0] ?? "") || looksSecret(value) ? "[credential hidden]" : match,
  );
  // token-like strings: 12+ chars mixing letters, digits and symbols
  s = s
    .split(/(\s+)/)
    .map((tok, i, arr) => {
      if (!tok.trim() || tok.startsWith("[")) return tok;
      if (tok.endsWith("]") && arr[i - 2]?.startsWith("[link:")) return tok; // host part of a redacted link
      const core = tok.replace(/^[("'`]+|[)"'`.,;!?]+$/g, "");
      if (core.length < 12 || MEDIA_FILE.test(core) || DATE_SHAPE.test(core) || ID_SHAPE.test(core)) return tok;
      if (/[A-Za-z]/.test(core) && /\d/.test(core) && /[^A-Za-z0-9]/.test(core)) return "[credential hidden]";
      return tok;
    })
    .join("");
  return s;
}
