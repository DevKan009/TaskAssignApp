import { addDays, format, startOfWeek } from "date-fns";

/** Parse YYYY-MM-DD as a local calendar date (no timezone drift). */
export function parseDay(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export const fmtDay = (d: Date) => format(d, "yyyy-MM-dd");
export const shortDate = (s: string) => format(parseDay(s), "d MMM");
export const longDate = (s: string) => format(parseDay(s), "EEEE, d MMMM");
export const monthTitle = (m: string) => format(parseDay(m + "-01"), "MMMM yyyy");
export const isMonth = (s: unknown): s is string => typeof s === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(s);
export const isDay = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

export function shiftMonth(m: string, by: number): string {
  const d = parseDay(m + "-01");
  return format(new Date(d.getFullYear(), d.getMonth() + by, 1), "yyyy-MM");
}

/** All days shown for a month, Monday-first, whole weeks. */
export function gridDays(month: string): string[] {
  const first = parseDay(month + "-01");
  const start = startOfWeek(first, { weekStartsOn: 1 });
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  const days: string[] = [];
  let d = start;
  while (d <= last || days.length % 7 !== 0) {
    days.push(fmtDay(d));
    d = addDays(d, 1);
  }
  return days;
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

export const dotDate = (t: { due_date: string | null; given_on: string }) => t.due_date ?? t.given_on;
