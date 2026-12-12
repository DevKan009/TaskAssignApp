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

const timeFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Current IST wall time as "HH:MM". */
export function nowTimeIST(): string {
  return timeFmt.format(new Date());
}
