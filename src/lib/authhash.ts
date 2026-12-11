// Shared by proxy.ts (edge-safe: Web Crypto only) and server code.
let warned = false;

export function getPasscode(): string {
  const p = process.env.APP_PASSCODE;
  if (!p) {
    if (!warned) {
      warned = true;
      console.warn("[taskpilot] APP_PASSCODE is not set. Using the default passcode 'daybook'. Set APP_PASSCODE before deploying.");
    }
    return "daybook";
  }
  return p;
}

export async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function authToken(passcode: string = getPasscode()): Promise<string> {
  return sha256Hex(passcode + (process.env.AUTH_SALT || "daybook-salt"));
}

export const AUTH_COOKIE = "db_auth";
export const WHO_COOKIE = "db_who";
export const COOKIE_MAX_AGE = 60 * 60 * 24 * 180;
