"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { busyness, type CourseResult } from "@/lib/search";
import { formatHour, fromMinutes, plural, toMinutes } from "@/lib/format";
import type { Filters } from "@/lib/filters";
import { sunTimes } from "@/lib/sun";

const STEP = 30;

/** The three stretches people plan around. Ends are inclusive. */
export const PARTS = [
  { label: "Morning", from: null, to: "11:59" },
  { label: "Midday", from: "12:00", to: "14:59" },
  { label: "Late", from: "15:00", to: null },
] as const;

/**
 * The day drawn from sunrise to sunset, with a bar for how many courses
 * have a time in each half hour. It's also the time filter: the two
 * handles set the earliest and latest tee time.
 *
 * The axis is that day's own daylight, so December is visibly shorter
 * than June, and a time near the right-hand edge is visibly near dark.
 */
export function DayRibbon({
  date,
  results,
  from,
  to,
  unit = "course",
  onChange,
}: {
  date: string;
  /** Matches for the whole day, ignoring the window. */
  results: CourseResult[];
  from: string | null;
  to: string | null;
  /** On one course's page the bars count its times instead. */
  unit?: "course" | "time";
  onChange: (change: Pick<Filters, "from" | "to">) => void;
}) {
  const { sunrise, sunset } = sunTimes(date);
  let start = toMinutes(sunrise);
  let end = toMinutes(sunset);
  for (const r of results) {
    start = Math.min(start, toMinutes(r.times[0].time));
    end = Math.max(end, toMinutes(r.times[r.times.length - 1].time) + 1);
  }
  start = Math.floor(start / STEP) * STEP;
  end = Math.ceil(end / STEP) * STEP;
  const steps = (end - start) / STEP;

  const clamp = (n: number) => Math.min(steps, Math.max(0, n));
  const setLow = from ? clamp(Math.floor((toMinutes(from) - start) / STEP)) : 0;
  const setHigh = to ? clamp(Math.ceil((toMinutes(to) + 1 - start) / STEP)) : steps;

  // Where the handles are mid-drag. Committed on release: the address bar
  // can't take an update per pixel (Safari refuses past 100 in 30s).
  const [drag, setDrag] = useState<[number, number] | null>(null);
  const [low, high] = drag ?? [setLow, Math.max(setLow + 1, setHigh)];

  const commit = () => {
    if (!drag) return;
    setDrag(null);
    onChange({
      from: drag[0] === 0 ? null : fromMinutes(start + drag[0] * STEP),
      to: drag[1] === steps ? null : fromMinutes(start + drag[1] * STEP - 1),
    });
  };

  // VoiceOver moves a slider without any of the events that end a drag.
  const settle = useEffectEvent(commit);
  useEffect(() => {
    if (!drag) return;
    const timer = setTimeout(() => settle(), 900);
    return () => clearTimeout(timer);
  }, [drag]);

  const bins = busyness(results, start, end, STEP, unit);
  const tallest = Math.max(1, ...bins);
  const at = (minutes: number) => ((minutes - start) / (end - start)) * 100;
  // Night where it's night, so a time before sunrise looks like one.
  const up = at(toMinutes(sunrise));
  const down = at(toMinutes(sunset));
  const between = (f: number) => up + (down - up) * f;
  const sky =
    `linear-gradient(90deg, var(--dark) ${up}%, var(--dawn) ${up}%, var(--midday) ${between(0.28)}%, ` +
    `var(--midday) ${between(0.7)}%, var(--dusk) ${down}%, var(--dark) ${down}%)`;
  const clock = (step: number) => formatHour(fromMinutes(start + step * STEP));

  const whole = low === 0 && high === steps;
  const summary = whole
    ? "Any time"
    : low === 0
      ? `Before ${clock(high)}`
      : high === steps
        ? `${clock(low)} or later`
        : `${clock(low)} to ${clock(high)}`;

  const hours: number[] = [];
  const every = end - start > 11 * 60 ? 180 : 120;
  for (let m = Math.ceil(start / 60) * 60; m <= end; m += 60) if (m % every === 0) hours.push(m);

  const slider = (which: 0 | 1) => ({
    type: "range" as const,
    min: 0,
    max: steps,
    step: 1,
    value: which ? high : low,
    className: "window-slider",
    "aria-label": which ? "Latest tee time" : "Earliest tee time",
    "aria-valuetext": clock(which ? high : low),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      const v = Number(e.target.value);
      setDrag(which ? [low, Math.max(low + 1, v)] : [Math.min(high - 1, v), high]);
    },
    onPointerUp: commit,
    onKeyUp: commit,
    onTouchEnd: commit,
    onBlur: commit,
  });

  return (
    <section aria-label="Time of day" className="px-4 pt-3">
      <div className="flex items-center justify-between gap-2">
        <p className="wide truncate font-bold" aria-live="polite">
          {summary}
        </p>
        <div className="-mr-2 flex">
          {PARTS.map((p) => {
            const on = from === p.from && to === p.to;
            return (
              <button
                key={p.label}
                type="button"
                aria-pressed={on}
                onClick={() => onChange(on ? { from: null, to: null } : { from: p.from, to: p.to })}
                className="flex h-11 items-center px-1 text-sm font-medium"
              >
                <span className={`rounded-md px-2 py-1 ${on ? "bg-accent text-on-accent" : "text-link"}`}>
                  {p.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Inset by half a handle, so 0% on the track is 0% on the slider. */}
      <div className="relative h-14 px-[1.375rem]">
        <div
          aria-hidden
          className="relative flex h-full items-end gap-px overflow-hidden rounded-lg px-px"
          style={{
            background:
              sky,
          }}
        >
          {bins.map((n, i) => (
            <span
              key={i}
              className="flex-1 rounded-t-[0.2rem]"
              style={{
                height: n ? `${14 + (n / tallest) * 74}%` : 0,
                background: "var(--bar)",
                opacity: i >= low && i < high ? 1 : 0.25,
              }}
            />
          ))}
        </div>
        <input {...slider(0)} />
        <input {...slider(1)} />
      </div>

      <div aria-hidden className="relative mx-[1.375rem] mt-1 h-4 text-xs text-ink-2">
        {hours.map((m) => (
          <span
            key={m}
            className="absolute -translate-x-1/2 whitespace-nowrap"
            style={{ left: `${Math.min(96, Math.max(4, at(m)))}%` }}
          >
            {formatHour(fromMinutes(m))}
          </span>
        ))}
      </div>
      <p className="sr-only">
        Sunrise {formatHour(sunrise)}, sunset {formatHour(sunset)}. The busiest half hour has{" "}
        {plural(Math.max(0, ...bins), unit)}.
      </p>
    </section>
  );
}
