"use client";

import { useRef } from "react";
import { addDays } from "date-fns";
import { fmtDay, parseDay } from "@/lib/dates";
import type { Cell } from "@/lib/calendar";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function MonthGrid({
  cells,
  selected,
  onSelect,
}: {
  cells: Cell[];
  selected: string;
  onSelect: (date: string) => void;
}) {
  const refs = useRef(new Map<string, HTMLButtonElement>());
  const dates = new Set(cells.map((c) => c.date));

  function move(from: string, by: number) {
    const next = fmtDay(addDays(parseDay(from), by));
    if (!dates.has(next)) return;
    onSelect(next);
    refs.current.get(next)?.focus();
  }

  return (
    <div className="min-w-0 w-full">
      <div className="grid grid-cols-[repeat(7,minmax(0,1fr))] gap-px px-px pb-1" aria-hidden>
        {WEEKDAYS.map((d) => (
          <div key={d} className="text-xs text-ink-2 px-1.5 sm:px-2">
            {d}
          </div>
        ))}
      </div>
      <div
        role="group"
        aria-label="Month"
        className="grid grid-cols-[repeat(7,minmax(0,1fr))] gap-px bg-line border border-line rounded-panel overflow-hidden"
      >
        {cells.map((c) => {
          const wash = c.holiday && c.holiday.kind !== "restricted";
          return (
            <button
              key={c.date}
              type="button"
              ref={(el) => {
                if (el) refs.current.set(c.date, el);
                else refs.current.delete(c.date);
              }}
              className="cell"
              aria-pressed={c.date === selected}
              aria-current={c.today ? "date" : undefined}
              aria-label={`${c.date}${c.holiday ? `, ${c.holiday.name}` : ""}${c.absentNames.length ? ", absent" : ""}${c.done ? ", done day" : ""}`}
              tabIndex={c.date === selected ? 0 : -1}
              data-sunday={c.sunday || undefined}
              data-out={!c.inMonth || undefined}
              data-done={(c.inMonth && c.done) || undefined}
              data-holiday={c.holiday ? (wash ? "wash" : "name") : undefined}
              data-absent={(c.inMonth && c.absentNames.length > 0) || undefined}
              onClick={() => onSelect(c.date)}
              onKeyDown={(e) => {
                const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
                if (step) {
                  e.preventDefault();
                  move(c.date, step);
                }
              }}
            >
              {c.holiday && (
                <span
                  aria-hidden
                  className={`sm:hidden absolute top-0 inset-x-0 h-1 bg-holiday-ink ${wash ? "" : "opacity-40"}`}
                />
              )}
              <span className="numeral" data-today={c.today || undefined}>
                {Number(c.date.slice(8))}
              </span>
              {c.holiday && (
                <span
                  title={c.holiday.name}
                  className={`hidden sm:block max-w-full line-clamp-2 leading-tight break-words text-xs mt-0.5 text-holiday-ink ${wash ? "" : "opacity-70"}`}
                >
                  {c.holiday.name}
                </span>
              )}
              {c.inMonth && c.absentNames.length > 0 && (
                <span className="hidden sm:block text-xs text-ink-2 mt-0.5">Absent</span>
              )}
              {c.convo && (
                <span aria-hidden className="absolute right-1.5 bottom-2 w-2.5 h-0.5 rounded-full bg-convo" title="Conversation" />
              )}
              {c.dots.length > 0 && (
                <span className="mt-auto pt-1 flex gap-1 flex-wrap" aria-hidden>
                  {c.dots.map((s, i) => (
                    <i key={i} className="dot" data-state={s} />
                  ))}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
