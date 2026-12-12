import { CalendarView } from "@/components/CalendarView";
import { MonthStrip } from "@/components/MonthStrip";
import { PersonSelect } from "@/components/PersonSelect";
import { requireMe } from "@/lib/auth";
import { aiEnabled } from "@/lib/ai/gemini";
import { buildMonth } from "@/lib/calendar";
import { gridDays } from "@/lib/dates";
import type { Message } from "@/lib/types";
import { isMonth } from "@/lib/dates";
import { todayIST } from "@/lib/ist.ts";
import { listPeopleCached as listPeople } from "@/lib/cached.ts";
import { listAbsences, listHolidays, listMessages, listTasks, resolveWho } from "@/lib/queries.ts";

export const dynamic = "force-dynamic";

export default async function CalendarPage({ searchParams }: PageProps<"/">) {
  const sp = await searchParams;
  const today = todayIST();
  const month = isMonth(sp.m) ? sp.m : today.slice(0, 7);
  const days = gridDays(month);
  const [me, people] = await Promise.all([requireMe(), listPeople()]);
  const who = resolveWho(typeof sp.who === "string" ? sp.who : undefined, me, people);
  const [tasks, holidays, absences, messages] = await Promise.all([
    listTasks(who.ids),
    listHolidays(),
    listAbsences(),
    listMessages(me.id, days[0], days[days.length - 1]),
  ]);
  const messagesByDay: Record<string, Message[]> = {};
  for (const m of messages) (messagesByDay[m.date] ??= []).push(m);
  const data = buildMonth({
    month,
    today,
    tasks,
    holidays,
    absences,
    people,
    filterIds: who.ids,
    convoDates: new Set(Object.keys(messagesByDay)),
  });
  const initialSelected = today.startsWith(month) ? today : month + "-01";

  return (
    <div className="grid gap-4 min-w-0 grid-cols-[minmax(0,1fr)]">
      <div className="grid gap-3 min-w-0 sm:flex sm:items-center">
        <MonthStrip month={month} counts={data.counts} who={who.value} />
        <div className="justify-self-end"><PersonSelect people={people} value={who.value} basePath="/" params={{ m: month }} /></div>
      </div>
      <CalendarView
        key={month + who.value}
        cells={data.cells}
        tasksByDay={data.tasksByDay}
        people={people}
        me={me}
        today={today}
        absences={absences}
        viewPersonId={who.ids?.length === 1 ? who.ids[0] : null}
        initialSelected={initialSelected}
        messagesByDay={messagesByDay}
        aiEnabled={aiEnabled()}
      />
    </div>
  );
}
