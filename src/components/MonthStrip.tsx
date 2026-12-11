import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { monthTitle, shiftMonth } from "@/lib/dates";
import type { MonthData } from "@/lib/calendar";

export function MonthStrip({ month, counts, who }: { month: string; counts: MonthData["counts"]; who: string }) {
  const href = (m: string) => `/?m=${m}&who=${who}`;
  const segs: [string, number][] = [
    ["Given", counts.given],
    ["Done", counts.done],
    ["Open", counts.open],
  ];
  if (counts.overdue > 0) segs.push(["Overdue", counts.overdue]);
  if (counts.absent > 0) segs.push(["Absent", counts.absent]);
  segs.push(["Holidays", counts.holidays]);

  return (
    <div className="panel flex flex-wrap sm:flex-nowrap overflow-visible sm:overflow-x-auto min-w-0 w-full sm:w-auto sm:flex-1" role="group" aria-label="Month summary">
      <div className="w-full sm:w-auto border-b sm:border-b-0 sm:border-r border-line flex items-center gap-1 px-2 py-2 sm:shrink-0">
        <Link href={href(shiftMonth(month, -1))} aria-label="Previous month" className="p-1.5 rounded-md text-ink-2 hover:bg-surface-2 hover:text-ink transition-colors duration-150">
          <ChevronLeft size={16} strokeWidth={1.75} />
        </Link>
        <h1 className="text-xl font-semibold whitespace-nowrap px-1">{monthTitle(month)}</h1>
        <Link href={href(shiftMonth(month, 1))} aria-label="Next month" className="p-1.5 rounded-md text-ink-2 hover:bg-surface-2 hover:text-ink transition-colors duration-150">
          <ChevronRight size={16} strokeWidth={1.75} />
        </Link>
      </div>
      {segs.map(([label, value]) => (
        <div key={label} className="flex-1 sm:flex-none min-w-0 px-1 sm:px-4 py-2 [&_*]:truncate border-r border-line last:border-r-0 flex flex-col justify-center">
          <span className="text-[0.6875rem] sm:text-xs tracking-tight sm:tracking-normal text-ink-2 leading-tight">{label}</span>
          <span className="text-xl font-semibold leading-tight">{value}</span>
        </div>
      ))}
    </div>
  );
}
