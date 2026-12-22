"use client";

import { useEffect, useRef } from "react";
import { addDays, formatLongDate, plural } from "@/lib/format";
import { DAYS_AHEAD } from "@/lib/filters";
import { Icon } from "./icons";

/**
 * The next ten days, each with how many courses have a time that fits
 * the search. A day still loading shows nothing rather than a zero.
 */
export function DayStrip({
  today,
  active,
  counts,
  unit = "course",
  onPick,
}: {
  today: string;
  active: string;
  /** How many match on each day, of whatever `unit` says. */
  counts?: ReadonlyMap<string, number>;
  unit?: "course" | "time";
  onPick: (date: string) => void;
}) {
  const strip = useRef<HTMLDivElement>(null);

  // A day picked from a link or a suggestion may be off the edge.
  useEffect(() => {
    const el = strip.current?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (!el || !strip.current) return;
    const { offsetLeft, offsetWidth } = el;
    const { scrollLeft, clientWidth } = strip.current;
    if (offsetLeft < scrollLeft || offsetLeft + offsetWidth > scrollLeft + clientWidth) {
      strip.current.scrollLeft = offsetLeft - clientWidth / 2 + offsetWidth / 2;
    }
  }, [active]);

  return (
    <div
      ref={strip}
      role="group"
      aria-label="Day"
      className="no-scrollbar relative flex gap-1 overflow-x-auto px-3 pb-2"
    >
      {Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i)).map((date) => {
        const on = date === active;
        const count = counts?.get(date);
        const d = new Date(`${date}T12:00:00`);
        return (
          <button
            key={date}
            type="button"
            aria-pressed={on}
            aria-label={
              formatLongDate(date) +
              (count === undefined
                ? ""
                : unit === "course" ? `, ${plural(count, "course")} with times` : `, ${plural(count, "time")}`)
            }
            onClick={() => onPick(date)}
            className={`flex min-w-[3.25rem] flex-1 flex-col items-center rounded-xl py-1.5 leading-tight ${
              on ? "bg-accent text-on-accent" : "text-on-night active:bg-night-2"
            }`}
          >
            <span className={`text-xs font-medium ${on ? "" : "text-on-night-2"}`}>
              {date === today ? "Today" : d.toLocaleDateString("en-US", { weekday: "short" })}
            </span>
            <span className="text-lg font-bold">{d.getDate()}</span>
            {counts && (
              <span
                className={`flex h-3.5 items-center gap-0.5 text-xs font-medium ${
                  on ? "" : "text-on-night-2"
                }`}
              >
                {count !== undefined && (
                  <>
                    {unit === "course" && <Icon name="flag" className="h-2.5 w-2.5" />}
                    {count}
                  </>
                )}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
