"use client";

import { useState } from "react";
import { longDate } from "@/lib/dates";
import type { Cell } from "@/lib/calendar";
import type { Message, Person } from "@/lib/types";
import { CallTools } from "./CallTools";
import { MessageList } from "./MessageList";
import { MonthGrid } from "./MonthGrid";

export function LogView({
  cells,
  byDay,
  initialSelected,
  people,
  me,
  aiEnabled,
}: {
  cells: Cell[];
  byDay: Record<string, Message[]>;
  initialSelected: string;
  people: Person[];
  me: Person;
  aiEnabled: boolean;
}) {
  const [selected, setSelected] = useState(initialSelected);
  const cell = cells.find((c) => c.date === selected) ?? cells[0];
  return (
    <div className="grid gap-6 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_360px] items-start min-w-0">
      <MonthGrid cells={cells} selected={cell.date} onSelect={setSelected} />
      <section className="panel p-4 grid gap-3 content-start min-w-0" aria-label={longDate(cell.date)}>
        <h2 className="text-xl font-semibold">{longDate(cell.date)}</h2>
        {cell.holiday && <p className="text-sm text-holiday-ink">{cell.holiday.name}</p>}
        <MessageList messages={byDay[cell.date] ?? []} people={people} aiEnabled={aiEnabled} />
        <CallTools key={cell.date} date={cell.date} people={people} me={me} aiEnabled={aiEnabled} />
      </section>
    </div>
  );
}
