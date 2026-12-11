// Redaction applied to every string before it goes to Gemini. Dependency-free.
const KEYWORDS = "password|passwd|pass|pwd|otp|pin|username|user name|login|cpanel";
const CRED_RE = new RegExp(String.raw`\b(?:${KEYWORDS})\b\s*(?:[:=]|-|\bis\b|\bhai\b)\s*\S+`, "gi");
const MEDIA_FILE = /\.(jpe?g|png|gif|webp|mp4|mov|opus|m4a|ogg|mp3|aac|pdf|docx?|xlsx?|pptx?|zip|txt|vcf)$/i;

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
  s = s.replace(CRED_RE, "[credential hidden]");
  // token-like strings: 12+ chars mixing letters, digits and symbols
  s = s
    .split(/(\s+)/)
    .map((tok, i, arr) => {
      if (!tok.trim() || tok.startsWith("[")) return tok;
      if (tok.endsWith("]") && arr[i - 2]?.startsWith("[link:")) return tok; // host part of a redacted link
      const core = tok.replace(/^[("'`]+|[)"'`.,;!?]+$/g, "");
      if (core.length < 12 || MEDIA_FILE.test(core)) return tok;
      if (/[A-Za-z]/.test(core) && /\d/.test(core) && /[^A-Za-z0-9]/.test(core)) return "[credential hidden]";
      return tok;
    })
    .join("");
  return s;
}
