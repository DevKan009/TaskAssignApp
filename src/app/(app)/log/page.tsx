import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ImportCallLog } from "@/components/ImportCallLog";
import { LogView } from "@/components/LogView";
import { aiEnabled } from "@/lib/ai/gemini";
import { requireMe } from "@/lib/auth";
import { buildMonth } from "@/lib/calendar";
import { gridDays, isMonth, monthTitle, shiftMonth } from "@/lib/dates";
import { todayIST } from "@/lib/ist.ts";
import { listPeopleCached as listPeople } from "@/lib/cached.ts";
import { listHolidays, listMessages } from "@/lib/queries.ts";
import type { Message } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function LogPage({ searchParams }: PageProps<"/log">) {
  const sp = await searchParams;
  const today = todayIST();
  const month = isMonth(sp.m) ? sp.m : today.slice(0, 7);
  const days = gridDays(month);
  const [me, holidays, people] = await Promise.all([requireMe(), listHolidays(), listPeople()]);
  const messages = await listMessages(me.id, days[0], days[days.length - 1]);
  const byDay: Record<string, Message[]> = {};
  for (const m of messages) (byDay[m.date] ??= []).push(m);
  const { cells } = buildMonth({
    month, today, tasks: [], holidays, absences: [], people, filterIds: null, convoDates: new Set(Object.keys(byDay)),
  });

  return (
    <div className="grid gap-4 min-w-0 grid-cols-[minmax(0,1fr)]">
      <div className="flex items-center gap-1">
        <Link href={`/log?m=${shiftMonth(month, -1)}`} aria-label="Previous month" className="p-1.5 rounded-md text-ink-2 hover:bg-surface-2 hover:text-ink">
          <ChevronLeft size={16} strokeWidth={1.75} />
        </Link>
        <h1 className="text-xl font-semibold px-1">{monthTitle(month)}</h1>
        <Link href={`/log?m=${shiftMonth(month, 1)}`} aria-label="Next month" className="p-1.5 rounded-md text-ink-2 hover:bg-surface-2 hover:text-ink">
          <ChevronRight size={16} strokeWidth={1.75} />
        </Link>
      </div>
      <ImportCallLog ownerId={me.id} people={people} />
      <LogView key={month} cells={cells} byDay={byDay} initialSelected={today.startsWith(month) ? today : month + "-01"} people={people} me={me} aiEnabled={aiEnabled()} />
    </div>
  );
}
