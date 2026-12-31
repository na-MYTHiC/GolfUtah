"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import type { CourseResult, TeeTime } from "@/lib/search";
import type { StaticCourse } from "@/lib/static-data";
import { formatPrice, formatTime, plural } from "@/lib/format";
import { slotKey } from "@/lib/seen";
import { inTheDark, sunTimes } from "@/lib/sun";
import { describeWeather, weatherAt, weatherFor, windLevel } from "@/lib/weather";
import { oldSince } from "./freshness";
import { Icon } from "./icons";
import { StarButton } from "./star-button";
import { Places, TimeChip, priceRange } from "./time-chip";

/** Enough to swipe through; the rest are on the course's page. */
const CHIPS = 12;

export const isFresh = (fresh: ReadonlySet<string>, slug: string, t: TeeTime) =>
  fresh.size > 0 && t.options.some((o) => fresh.has(slotKey(slug, o.time, o.holes, o.side)));

type Pick = (course: StaticCourse, time: TeeTime) => void;

/** One course: what it is, how it'll be out there, and its times. */
const CourseRow = memo(function CourseRow({
  result: { course, distance, times },
  date,
  query,
  fresh,
  forecast,
  since,
  onPick,
}: {
  result: CourseResult;
  date: string;
  query: string;
  fresh: ReadonlySet<string>;
  /** The weather line, already worded, so memo can compare it. */
  forecast: { text: string; windy: boolean } | null;
  /** When it was last read, if that was a while ago. */
  since: string | null;
  onPick: Pick;
}) {
  const sun = sunTimes(date, course.lat, course.lon);
  const low = Math.min(...times.map((t) => t.low ?? Infinity));
  const href = `/course/${course.slug}/${query}`;
  const shown = times.slice(0, CHIPS);
  // Not prefetched for every course on screen: the address changes with
  // each filter tap, and each one would be a request. Pointer down is
  // early enough to hide the wait.
  const router = useRouter();
  const link = { href, prefetch: false, onPointerDown: () => router.prefetch(href) };

  return (
    <li className="offscreen-ok bg-sheet pb-3 pt-0.5 lg:rounded-xl">
      <div className="flex items-center pr-4">
        <StarButton slug={course.slug} name={course.name} className="ml-1 text-ink-2" />
        <Link {...link} className="flex min-w-0 flex-1 items-center gap-3 py-1.5">
          <span className="min-w-0 flex-1">
            <span className="wide block truncate text-[1.0625rem] font-bold leading-snug">
              {course.name}
            </span>
            <span className="block truncate text-sm text-ink-2">
              {course.city}
              {distance != null && `, ${Math.round(distance)} mi`}
              {since && <span className="font-medium text-alert">, last checked {since}</span>}
              {forecast && (
                <span className={forecast.windy ? "font-medium text-alert" : ""}>
                  {"  "}
                  {forecast.text}
                </span>
              )}
            </span>
          </span>
          {low !== Infinity && (
            <span className="shrink-0 text-right text-sm text-ink-2">
              from <span className="text-lg font-bold text-link">{formatPrice(low)}</span>
            </span>
          )}
        </Link>
      </div>
      <div className="no-scrollbar flex gap-2 overflow-x-auto px-4 pt-1.5 [scroll-padding:1rem]" key={date}>
        {shown.map((t) => (
          <TimeChip
            key={t.time}
            time={t}
            dark={inTheDark(t.time, sun)}
            fresh={isFresh(fresh, course.slug, t)}
            onPick={() => onPick(course, t)}
          />
        ))}
        {times.length > shown.length && (
          <Link
            {...link}
            className="flex h-14 shrink-0 items-center rounded-lg px-4 text-sm font-semibold text-link"
          >
            All {times.length}
          </Link>
        )}
      </div>
    </li>
  );
});

export function CourseList({
  results,
  date,
  epochMs,
  query,
  fresh,
  onPick,
}: {
  results: CourseResult[];
  date: string;
  /** Now, for spotting a course that hasn't been read in a while. */
  epochMs: number;
  query: string;
  fresh: ReadonlySet<string>;
  onPick: Pick;
}) {
  return (
    <ul className="flex flex-col gap-1.5 lg:grid lg:grid-cols-2 lg:gap-3 lg:px-4">
      {results.map((r) => {
        const { course, times } = r;
        const hour = weatherAt(weatherFor(course.lat, course.lon, date), times[0].time);
        return (
          <CourseRowKeyed
            key={course.slug}
            result={r}
            date={date}
            query={query}
            fresh={fresh}
            since={oldSince(course.fetchedAt, epochMs)}
            text={
              hour
                ? `${describeWeather(hour.weatherCode).icon} ${hour.temperatureF}°` +
                  (windLevel(hour.windMph) === "calm" ? "" : ` ${hour.windMph} mph wind`)
                : ""
            }
            windy={hour ? windLevel(hour.windMph) === "windy" : false}
            onPick={onPick}
          />
        );
      })}
    </ul>
  );
}

function CourseRowKeyed({
  text,
  windy,
  ...rest
}: {
  result: CourseResult;
  date: string;
  query: string;
  fresh: ReadonlySet<string>;
  since: string | null;
  text: string;
  windy: boolean;
  onPick: Pick;
}) {
  const forecast = useMemo(() => (text ? { text, windy } : null), [text, windy]);
  return <CourseRow {...rest} forecast={forecast} />;
}

const PAGE = 60;

/** Every course's times in one list, by the hour. */
export function TimeList({
  results,
  date,
  fresh,
  onPick,
}: {
  results: CourseResult[];
  date: string;
  fresh: ReadonlySet<string>;
  onPick: Pick;
}) {
  const rows = useMemo(
    () =>
      results
        .flatMap(({ course, distance, times }) => times.map((t) => ({ course, distance, t })))
        .sort(
          (a, b) =>
            (a.t.time < b.t.time ? -1 : a.t.time > b.t.time ? 1 : 0) ||
            (a.distance ?? 0) - (b.distance ?? 0) ||
            a.course.name.localeCompare(b.course.name)
        ),
    [results]
  );

  // A summer Saturday is thousands of rows. Draw more as they're reached.
  const [limit, setLimit] = useState(PAGE);
  const end = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = end.current;
    if (!el) return;
    const seen = new IntersectionObserver(
      ([entry]) => entry.isIntersecting && setLimit((n) => n + PAGE),
      { rootMargin: "800px" }
    );
    seen.observe(el);
    return () => seen.disconnect();
  }, [limit, rows]);

  const hours = useMemo(() => {
    const groups = new Map<string, typeof rows>();
    for (const row of rows.slice(0, limit)) {
      const hour = `${row.t.time.slice(0, 2)}:00`;
      groups.set(hour, [...(groups.get(hour) ?? []), row]);
    }
    return [...groups];
  }, [rows, limit]);

  return (
    <>
      {hours.map(([hour, items]) => (
        <section key={hour} className="mb-1.5 bg-sheet lg:mx-4 lg:rounded-xl">
          <h3 className="wide px-4 pt-3 font-bold">{formatTime(hour).replace(":00", "")}</h3>
          <ul className="divide-y divide-line">
            {items.map(({ course, distance, t }) => (
              <li key={`${course.slug} ${t.time}`}>
                <button
                  type="button"
                  onClick={() => onPick(course, t)}
                  className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left active:bg-chip"
                >
                  <span className="narrow w-[4.75rem] shrink-0 whitespace-nowrap text-lg font-bold">
                    {formatTime(t.time)}
                  </span>
                  {/* The gap is kept in daylight too, so names line up. */}
                  <span className="-mx-2 w-3.5 shrink-0 text-ink-2">
                    {inTheDark(t.time, sunTimes(date, course.lat, course.lon)) && (
                      <>
                        <Icon name="moon" className="h-3.5 w-3.5" />
                        <span className="sr-only">In the dark</span>
                      </>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate font-medium">{course.name}</span>
                      {isFresh(fresh, course.slug, t) && (
                        <span className="rounded bg-accent px-1 text-xs font-bold text-on-accent">New</span>
                      )}
                    </span>
                    <span className="block truncate text-sm text-ink-2">
                      {[...new Set(t.options.map((o) => o.holes))].join(" or ")} holes
                      {distance != null && `, ${Math.round(distance)} mi`}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1 text-ink">
                    <span className="narrow font-semibold">{priceRange(t)}</span>
                    <span className="text-ink-2">
                      <Places open={t.spots} />
                      <span className="sr-only">{plural(t.spots, "place")} open</span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {limit < rows.length && (
        <button
          ref={end}
          type="button"
          onClick={() => setLimit((n) => n + PAGE)}
          className="min-h-14 w-full font-semibold text-link"
        >
          Show more times
        </button>
      )}
    </>
  );
}
