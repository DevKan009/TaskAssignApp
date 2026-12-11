"use client";

import { useState } from "react";
import type { Cell } from "@/lib/calendar";
import type { Absence, Message, Person, Task } from "@/lib/types";
import { DayPanel } from "./DayPanel";
import { MonthGrid } from "./MonthGrid";

export function CalendarView({
  cells,
  tasksByDay,
  people,
  me,
  today,
  absences,
  viewPersonId,
  initialSelected,
  messagesByDay,
  aiEnabled,
}: {
  cells: Cell[];
  tasksByDay: Record<string, Task[]>;
  people: Person[];
  me: Person;
  today: string;
  absences: Absence[];
  viewPersonId: number | null;
  initialSelected: string;
  messagesByDay: Record<string, Message[]>;
  aiEnabled: boolean;
}) {
  const [selected, setSelected] = useState(initialSelected);
  const cell = cells.find((c) => c.date === selected) ?? cells[0];

  return (
    <div className="grid gap-6 grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_360px] items-start min-w-0">
      <MonthGrid cells={cells} selected={cell.date} onSelect={setSelected} />
      <DayPanel
        key={cell.date}
        cell={cell}
        tasks={tasksByDay[cell.date] ?? []}
        people={people}
        me={me}
        today={today}
        absences={absences}
        viewPersonId={viewPersonId}
        messages={messagesByDay[cell.date] ?? []}
        aiEnabled={aiEnabled}
      />
    </div>
  );
}
