// Everything in Taskpilot is Asia/Kolkata. Dates are YYYY-MM-DD text, timestamps ISO text.
const dayFmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function toISTDate(iso: string | Date): string {
  return dayFmt.format(typeof iso === "string" ? new Date(iso) : iso);
}

export function todayIST(): string {
  return toISTDate(new Date());
}

export function nowISO(): string {
  return new Date().toISOString();
}
