"use client";

import Link from "next/link";
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { NO_FILTERS, useFilters, type Filters } from "@/lib/filters";
import { fetchDay, useDays } from "@/lib/days";
import { countTimes, originFor, search, type CourseResult, type TeeTime } from "@/lib/search";
import type { StaticCourse } from "@/lib/static-data";
import { formatLongDate, plural } from "@/lib/format";
import { markSeen, slotKey } from "@/lib/seen";
import { useLocation } from "@/lib/location";
import { weatherFor } from "@/lib/weather";
import { noteSearch } from "@/lib/trail";
import { AppName } from "./app-name";
import { CourseMap } from "./course-map";
import { DayRibbon } from "./day-ribbon";
import { DayStrip } from "./day-strip";
import { FilterBar } from "./filter-bar";
import { SettingsButton } from "./settings-button";
import { COLUMN, Screen, Waiting } from "./frame";
import { Freshness, oldSince } from "./freshness";
import { useCurrent, useStarred, useWeather } from "./hooks";
import { CourseList, TimeList } from "./results";
import { SlotSheet, type Picked } from "./slot-sheet";

const VIEWS = [
  { view: "course", label: "By course" },
  { view: "time", label: "By time" },
  { view: "map", label: "Map" },
] as const;

const NOTHING_NEW: ReadonlySet<string> = new Set();

/** The first screen: a day, and every course with a time that fits. */
export function TeeTimes() {
  const { filters, set, today, now, query } = useFilters(true);
  const { date } = filters;
  const days = useDays(date, today);
  const starred = useStarred();
  const location = useLocation();
  const [picked, setPicked] = useState<Picked | null>(null);

  const origin = useMemo(() => originFor(filters, location.coords), [filters, location.coords]);
  const held = days.get(date);
  const file = held?.file;

  const here = useMemo(
    () => (file && date >= today ? search(file.courses, date, filters, now, origin, starred) : undefined),
    [file, date, today, filters, now, origin, starred]
  );
  // Every other day is searched too: it's what the day strip counts, and
  // how an empty day can point to the next that isn't. After this day is on
  // screen, so a tap never waits for all ten.
  const later = useDeferredValue(useMemo(() => ({ days, filters, now, origin, starred }), [days, filters, now, origin, starred]));
  const elsewhere = useMemo(() => {
    const out = new Map<string, number>();
    for (const [day, { file }] of later.days) {
      if (file && day >= later.now.date) {
        out.set(day, search(file.courses, day, later.filters, later.now, later.origin, later.starred).results.length);
      }
    }
    return out;
  }, [later]);
  const counts = useMemo(
    () => (here ? new Map(elsewhere).set(date, here.results.length) : elsewhere),
    [elsewhere, here, date]
  );

  const latest = useCurrent(
    picked ? days.get(picked.date)?.file?.courses.find((c) => c.slug === picked.course.slug) : undefined,
    picked ? days.get(picked.date)?.file : undefined,
    picked?.date ?? date
  );

  const fresh = useMemo(() => {
    if (!file) return NOTHING_NEW;
    const keys = file.courses.flatMap((c) =>
      c.slots.map((s) => slotKey(c.slug, s.time, s.holes, s.side))
    );
    return markSeen(date, keys, now.epochMs);
  }, [file, date, now.epochMs]);

  const playing = useMemo(() => file?.courses.filter((c) => c.slots.length > 0), [file]);
  useWeather(playing, date);
  useEffect(() => noteSearch(query), [query]);

  const pick = useCallback(
    (course: StaticCourse, time: TeeTime) => setPicked({ course, date, time }),
    [date]
  );
  // A different day is a different list; start it from the top.
  const goTo = (next: string) => {
    set({ date: next });
    if (window.scrollY > 200) window.scrollTo({ top: 0 });
  };

  const list = (results: CourseResult[]) => (
    <CourseList
      results={results}
      date={date}
      // Only where one course is behind the rest: the header speaks for the file.
      epochMs={oldSince(file?.generatedAt, now.epochMs) ? 0 : now.epochMs}
      query={query}
      fresh={fresh}
      onPick={pick}
    />
  );

  const matching = here
    ? here.results.length
      ? `Show ${plural(here.results.length, "course")}`
      : "No matches this day"
    : "Done";

  return (
    <Screen
      title={
        // Large text on a small phone: when the times were read gets its own line.
        <div className="@container">
          <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-1 px-4">
            <AppName />
            <p className="min-w-0 flex-1 pl-2 text-right text-sm leading-tight text-ink-2 @max-[18rem]:order-last @max-[18rem]:basis-full @max-[18rem]:pb-2 @max-[18rem]:pl-0 @max-[18rem]:text-left">
              <Freshness at={file?.generatedAt} now={now} />
            </p>
            <SettingsButton />
          </div>
        </div>
      }
      pinned={
        <>
          <div className="bg-page">
            <div className={COLUMN}>
              <DayStrip today={today} active={date} counts={counts} onPick={goTo} />
            </div>
          </div>
          <div className="border-b border-line bg-sheet">
            <div className={COLUMN}>
              <FilterBar
                filters={filters}
                set={set}
                matching={matching}
                where={{ origin, location }}
              />
            </div>
          </div>
        </>
      }
    >
      <div className={COLUMN}>
        {!here ? (
          held && !file ? (
            <Failed date={date} />
          ) : (
            <Waiting />
          )
        ) : (
          <>
            {here.allDay.length > 0 && (
              <div className="bg-sheet pb-2 lg:mx-4 lg:mt-4 lg:rounded-xl">
                <DayRibbon
                  date={date}
                  results={here.allDay}
                  from={filters.from}
                  to={filters.to}
                  onChange={set}
                />
              </div>
            )}

            {here.results.length > 0 ? (
              <>
                <div className="flex items-center justify-between gap-3 px-4 py-1">
                  <h2 className="text-sm text-ink-2" aria-live="polite">
                    <strong className="text-ink">{plural(here.results.length, "course")}</strong>,{" "}
                    {plural(countTimes(here.results), "time")}
                  </h2>
                  <div role="group" aria-label="Show as" className="-mr-3 flex text-sm font-semibold">
                    {VIEWS.map(({ view, label }) => (
                      <button
                        key={view}
                        type="button"
                        aria-pressed={filters.view === view}
                        onClick={() => set({ view })}
                        className={`h-11 whitespace-nowrap px-2.5 ${
                          filters.view === view
                            ? "text-ink underline decoration-accent decoration-[0.2rem] underline-offset-[0.375rem]"
                            : "text-ink-2"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                {filters.view === "map" ? (
                  <CourseMap
                    key={`${filters.near} ${filters.radius} ${filters.region} ${filters.county} ${filters.q} ${filters.starred}`}
                    results={here.results}
                    me={location.coords}
                    list={list}
                  />
                ) : filters.view === "time" ? (
                  <TimeList key={date + query} date={date} results={here.results} fresh={fresh} onPick={pick} />
                ) : (
                  list(here.results)
                )}
              </>
            ) : (
              <Nothing filters={filters} today={today} counts={counts} found={here} set={set} goTo={goTo} />
            )}

            <Rest found={here} filters={filters} query={query} set={set} />
          </>
        )}
      </div>

      {picked && (
        <SlotSheet
          picked={picked}
          players={filters.players}
          weather={weatherFor(picked.course.lat, picked.course.lon, picked.date)}
          latest={latest.course}
          at={latest.at}
          now={now}
          onClose={() => setPicked(null)}
        />
      )}
    </Screen>
  );
}

const act = "min-h-11 rounded-lg bg-accent px-4 font-bold text-on-accent";

export function Failed({ date }: { date: string }) {
  const [trying, setTrying] = useState(false);
  return (
    <div className="px-4 py-12 text-center" role="alert">
      <p className="wide text-lg font-bold">Tee times didn&apos;t load</p>
      <p className="mt-1 text-ink-2">Check your signal, then try again.</p>
      <button
        type="button"
        disabled={trying}
        onClick={() => {
          setTrying(true);
          void fetchDay(date).finally(() => setTrying(false));
        }}
        className={`mt-4 ${act}`}
      >
        {trying ? "Trying…" : "Try again"}
      </button>
    </div>
  );
}

/** An empty day: why, and the shortest way to one that isn't. */
function Nothing({
  filters,
  today,
  counts,
  found,
  set,
  goTo,
}: {
  filters: Filters;
  today: string;
  counts: ReadonlyMap<string, number>;
  found: ReturnType<typeof search>;
  set: (change: Partial<Filters>) => void;
  goTo: (date: string) => void;
}) {
  const next = [...counts].filter(([d, n]) => d > filters.date && n > 0).sort()[0];
  const hidden = found.filteredOut.length;
  return (
    <div className="px-4 py-10 text-center">
      <p className="wide text-lg font-bold">
        {hidden
          ? "No times fit your search"
          : `No tee times ${filters.date === today ? "left today" : "listed for this day"}`}
      </p>
      <p className="mx-auto mt-1 max-w-prose text-ink-2">
        {hidden
          ? `${plural(hidden, "course has", "courses have")} other times on ${formatLongDate(filters.date)}.`
          : "Courses close for snow, and many only list times a few days ahead."}
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {next && (
          <button type="button" onClick={() => goTo(next[0])} className={act}>
            {formatLongDate(next[0])}: {plural(next[1], "course")}
          </button>
        )}
        {(hidden > 0 || !next) && (
          <button
            type="button"
            onClick={() => set(NO_FILTERS)}
            className="min-h-11 rounded-lg bg-chip px-4 font-semibold"
          >
            Clear the search
          </button>
        )}
      </div>
    </div>
  );
}

/** Everything in the chosen place that isn't in the list, and why. */
function Rest({
  found,
  filters,
  query,
  set,
}: {
  found: ReturnType<typeof search>;
  filters: Filters;
  query: string;
  set: (change: Partial<Filters>) => void;
}) {
  const { filteredOut, quiet, unreachable, results } = found;
  return (
    <div className="mt-3 flex flex-col gap-1 px-4 text-[0.9375rem]">
      {results.length > 0 && filteredOut.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-2 text-ink-2">
          {plural(filteredOut.length, "course has", "courses have")} times that don&apos;t fit your
          search.
          <button
            type="button"
            onClick={() => set({ players: 1, holes: null, from: null, to: null, maxPrice: null, light: false })}
            className="min-h-11 font-semibold text-link"
          >
            Show {filteredOut.length === 1 ? "it" : "them"}
          </button>
        </p>
      )}
      {unreachable.length > 0 && (
        <Listing
          title={`Couldn't check ${plural(unreachable.length, "course")}`}
          courses={unreachable}
          query={query}
        />
      )}
      {quiet.length > 0 && (
        <Listing
          title={`${plural(quiet.length, "course")} with nothing listed ${
            filters.starred ? "among your starred" : "this day"
          }`}
          courses={quiet}
          query={query}
        />
      )}
    </div>
  );
}

function Listing({ title, courses, query }: { title: string; courses: StaticCourse[]; query: string }) {
  return (
    <details>
      <summary className="flex min-h-11 items-center font-semibold text-link">{title}</summary>
      <ul className="grid sm:grid-cols-2 lg:grid-cols-3">
        {courses.map((c) => (
          <li key={c.slug}>
            <Link
              href={`/course/${c.slug}/${query}`}
              prefetch={false}
              className="flex min-h-11 items-center gap-2"
            >
              <span className="truncate font-medium">{c.name}</span>
              <span className="shrink-0 text-sm text-ink-2">{c.city}</span>
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
