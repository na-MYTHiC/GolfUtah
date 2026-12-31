"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { DAYS_AHEAD, useFilters } from "@/lib/filters";
import { useDays } from "@/lib/days";
import { originFor, search, type TeeTime } from "@/lib/search";
import { loadCourseInfo, type CourseInfo, type StaticSlot } from "@/lib/static-data";
import { canCheckLive, fetchLiveSlots } from "@/lib/live";
import { getProfile } from "@/lib/course-profiles";
import { CALL_FIRST, needsCall } from "@/lib/unconfirmed";
import { addDays, formatHour, formatLongDate, plural } from "@/lib/format";
import { markSeen, slotKey } from "@/lib/seen";
import { inTheDark, sunTimes } from "@/lib/sun";
import { useLocation } from "@/lib/location";
import { mapsUrl } from "@/lib/booking";
import { previousScreen } from "@/lib/trail";
import { describeWeather, weatherFor, windLevel, type DayWeather } from "@/lib/weather";
import { DayRibbon, PARTS } from "@/app/components/day-ribbon";
import { DayStrip } from "@/app/components/day-strip";
import { FilterBar } from "@/app/components/filter-bar";
import { COLUMN, Screen, Waiting } from "@/app/components/frame";
import { Freshness } from "@/app/components/freshness";
import { useWeather } from "@/app/components/hooks";
import { Icon } from "@/app/components/icons";
import { isFresh } from "@/app/components/results";
import { SlotSheet, type Picked } from "@/app/components/slot-sheet";
import { StarButton } from "@/app/components/star-button";
import { Failed } from "@/app/components/tee-times";
import { TimeChip } from "@/app/components/time-chip";

export interface CourseSeed {
  slug: string;
  name: string;
  city: string;
  county: string;
  bookingUrl: string;
}

const NONE: ReadonlySet<string> = new Set();

/** How often a course page left open asks the course again. */
const LIVE_EVERY_MS = 2 * 60 * 1000;

/** One course: all its times for a day, the weather, and what it's like. */
export function CourseDetail({ slug, name, city, county, bookingUrl }: CourseSeed) {
  const router = useRouter();
  const { filters: raw, set, today, now, query } = useFilters();
  const { date } = raw;
  // A place filter chose which courses to list. This one's been chosen.
  const filters = useMemo(
    () => ({ ...raw, near: "", radius: null, region: "", county: "", q: "", starred: false }),
    [raw]
  );
  const days = useDays(date, today);
  const { coords } = useLocation();
  const origin = useMemo(() => originFor(raw, coords), [raw, coords]);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [info, setInfo] = useState<CourseInfo | null>(null);
  const [arrivedWith] = useState(query);

  const held = days.get(date);
  const file = held?.file;
  const published = file?.courses.find((c) => c.slug === slug);

  // Where the booking system lets a phone ask it directly, ask. The
  // published copy is already on screen, so a slow or failed check costs
  // nothing. See lib/live.ts.
  const [live, setLive] = useState<{ date: string; at: string; slots: StaticSlot[] } | null>(null);
  const platform = published?.platform;
  const id = published?.id;
  useEffect(() => {
    if (!platform || !id || !canCheckLive(platform)) return;
    let current = true;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const slots = await fetchLiveSlots(platform, id, name, date);
      if (current && slots) setLive({ date, at: new Date().toISOString(), slots });
    };
    void check();
    const timer = setInterval(check, LIVE_EVERY_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      current = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [platform, id, name, date]);

  // Whichever was read last. A live answer from ten minutes ago loses to
  // a published copy from two.
  const useLive = live?.date === date && (!file || live.at > file.generatedAt);
  const course = useMemo(
    () =>
      published && useLive && live
        ? { ...published, slots: live.slots, error: undefined, partial: false }
        : published,
    [published, useLive, live]
  );

  useEffect(() => {
    let current = true;
    void loadCourseInfo().then((all) => current && setInfo(all[slug] ?? null));
    return () => {
      current = false;
    };
  }, [slug]);

  const courses = useMemo(() => (course ? [course] : undefined), [course]);
  useWeather(courses, date);
  const weather = course ? weatherFor(course.lat, course.lon, date) : null;

  const found = useMemo(
    () => (courses ? search(courses, date, filters, now, origin, NONE) : null),
    [courses, date, filters, now, origin]
  );
  const result = found?.results[0];
  const day = found?.allDay[0];

  const counts = useMemo(() => {
    const out = new Map<string, number>();
    for (const [d, { file }] of days) {
      const c = file?.courses.filter((c) => c.slug === slug);
      if (c && d >= today) {
        const r = search(c, d, filters, now, null, NONE).results[0];
        out.set(d, r?.times.length ?? 0);
      }
    }
    if (result) out.set(date, result.times.length);
    return out;
  }, [days, slug, filters, now, today, result, date]);

  // The whole day's list, as the first screen does: recording one course
  // alone would make every other course's times look new afterwards.
  const fresh = useMemo(() => {
    if (!file) return NONE;
    const keys = file.courses.flatMap((c) =>
      c.slots.map((s) => slotKey(c.slug, s.time, s.holes, s.side))
    );
    return markSeen(date, keys, now.epochMs);
  }, [file, date, now.epochMs]);

  const others = [...counts].filter(([d, n]) => d !== date && n > 0).sort();
  // The next day with times, or failing that an earlier one.
  const next = others.find(([d]) => d > date) ?? others[0];
  // Only claim the whole stretch is empty once all of it has been read.
  const allRead = Array.from({ length: DAYS_AHEAD }, (_, i) =>
    days.get(addDays(today, i))?.file?.courses.find((c) => c.slug === slug)
  ).every((c) => c && !c.error);
  const allEmpty = allRead && !next && filters.players === 1 && !filters.holes && !filters.maxPrice && !filters.from && !filters.to;
  const back = (
    <Link
      href={`/${query}`}
      onClick={(e) => {
        const from = previousScreen();
        // Going back keeps the list's scroll position. But a day or filter
        // changed here should still be set when the list reappears.
        if (from && (from !== "/" || query === arrivedWith)) {
          e.preventDefault();
          router.back();
        }
      }}
      aria-label="Back"
      className="flex h-12 w-12 shrink-0 items-center justify-center"
    >
      <Icon name="back" className="h-6 w-6" />
    </Link>
  );

  return (
    <Screen
      title={
        <div className="flex items-start pb-2 pr-2">
          {back}
          <div className="min-w-0 flex-1 pt-2.5">
            <h1 className="wide text-xl font-extrabold leading-tight">{name}</h1>
            <p className="mt-0.5 text-sm text-ink-2">
              {city}, {county} County
              {result?.distance != null && `, ${Math.round(result.distance)} mi away`}
            </p>
            <p className="text-sm text-ink-2">
              <Freshness at={useLive ? live?.at : file?.generatedAt} now={now} live={useLive} />
              {/* Keeps the line while there's nothing to say on it yet. */}
              &nbsp;
            </p>
          </div>
          <StarButton slug={slug} name={name} />
        </div>
      }
      pinned={
        <>
          <div className="bg-page">
            <div className={COLUMN}>
              <DayStrip
                today={today}
                active={date}
                counts={counts}
                unit="time"
                onPick={(d) => set({ date: d })}
              />
            </div>
          </div>
          <div className="border-b border-line bg-sheet">
            <div className={COLUMN}>
              <FilterBar
                filters={raw}
                set={set}
                matching={result ? `Show ${plural(result.times.length, "time")}` : "Done"}
              />
            </div>
          </div>
        </>
      }
    >
      <div className={COLUMN}>
        {!found ? (
          held && !file ? (
            <Failed date={date} />
          ) : (
            <Waiting />
          )
        ) : (
          <section aria-label="Tee times" className="bg-sheet pb-4 lg:mt-4 lg:rounded-xl">
            {day && (
              <DayRibbon
                date={date}
                results={found.allDay}
                from={filters.from}
                to={filters.to}
                unit="time"
                onChange={set}
              />
            )}
            {result && needsCall(slug) && (
              <p className="px-4 pt-3 text-sm font-medium text-alert">{CALL_FIRST}</p>
            )}
            {result && course ? (
              <Times
                times={result.times}
                sun={sunTimes(date, course.lat, course.lon)}
                isNew={(t) => isFresh(fresh, slug, t)}
                onPick={(time) => setPicked({ course, date, time })}
              />
            ) : (
              <div className="px-4 py-8 text-center">
                <p className="wide text-lg font-bold">
                  {found.unreachable.length
                    ? "Couldn't check this course"
                    : found.filteredOut.length
                      ? "No times fit your search"
                      : date === today
                        ? "No times left today"
                        : "Nothing listed for this day"}
                </p>
                <p className="mx-auto mt-1 max-w-prose text-ink-2">
                  {found.unreachable.length
                    ? "Its booking system didn't answer. Its own page may still be working."
                    : found.filteredOut.length
                      ? "There are other times on this day."
                      : allEmpty
                        ? "Nothing is listed in the next ten days. It may be closed for the season."
                        : "It may be full, closed for the season, or not open for booking yet."}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {found.filteredOut.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        set({ players: 1, holes: null, from: null, to: null, maxPrice: null })
                      }
                      className="min-h-11 rounded-lg bg-accent px-4 font-bold text-on-accent"
                    >
                      Show all times
                    </button>
                  )}
                  {next && (
                    <button
                      type="button"
                      onClick={() => set({ date: next[0] })}
                      className="min-h-11 rounded-lg bg-chip px-4 font-semibold"
                    >
                      {formatLongDate(next[0])}: {plural(next[1], "time")}
                    </button>
                  )}
                </div>
              </div>
            )}
            {course?.partial && (
              <p className="px-4 pt-3 text-sm text-ink-2">
                This course&apos;s list may be missing some times. Its own page has them all.
              </p>
            )}
          </section>
        )}

        <div className="mt-1.5 flex flex-col gap-1.5 lg:mt-3 lg:grid lg:grid-cols-2 lg:gap-3">
          {weather && <Hours weather={weather} date={date} />}
          <About slug={slug} name={name} city={city} info={info} bookingUrl={bookingUrl} />
        </div>
      </div>

      {picked && (
        <SlotSheet
          picked={picked}
          players={filters.players}
          weather={weather}
          onClose={() => setPicked(null)}
        />
      )}
    </Screen>
  );
}

function Times({
  times,
  sun,
  isNew,
  onPick,
}: {
  times: TeeTime[];
  sun: ReturnType<typeof sunTimes>;
  isNew: (t: TeeTime) => boolean;
  onPick: (t: TeeTime) => void;
}) {
  return PARTS.map((part) => {
    const mine = times.filter(
      (t) => (!part.from || t.time >= part.from) && (!part.to || t.time <= part.to)
    );
    if (mine.length === 0) return null;
    return (
      <div key={part.label} className="px-4 pt-4">
        <h2 className="wide font-bold">
          {part.label}{" "}
          <span className="text-sm font-normal text-ink-2">{plural(mine.length, "time")}</span>
        </h2>
        <div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(5.75rem,1fr))] gap-2">
          {mine.map((t) => (
            <TimeChip key={t.time} time={t} dark={inTheDark(t.time, sun)} fresh={isNew(t)} onPick={() => onPick(t)} />
          ))}
        </div>
      </div>
    );
  });
}

/** Weather through the playing day, wind included: it's what costs shots. */
function Hours({ weather, date }: { weather: DayWeather; date: string }) {
  const from = (weather.sunrise ?? "07:00").slice(0, 2);
  const to = (weather.sunset ?? "20:00").slice(0, 2);
  const hours = weather.hours.filter((h) => h.time.slice(0, 2) >= from && h.time.slice(0, 2) <= to);
  return (
    <section className="bg-sheet py-4 lg:rounded-xl">
      <h2 className="wide px-4 font-bold">Weather on {formatLongDate(date)}</h2>
      {weather.sunrise && weather.sunset && (
        <p className="px-4 text-sm text-ink-2">
          Sunrise {formatHour(weather.sunrise)}, sunset {formatHour(weather.sunset)}
        </p>
      )}
      <ol className="no-scrollbar mt-3 flex overflow-x-auto px-2">
        {hours.map((h) => {
          const sky = describeWeather(h.weatherCode);
          const wind = windLevel(h.windMph);
          return (
            <li key={h.time} className="flex min-w-14 flex-1 flex-col items-center text-sm">
              <span className="whitespace-nowrap text-ink-2">{formatHour(h.time)}</span>
              <span role="img" aria-label={sky.label} className="my-1 text-xl leading-none">
                {sky.icon}
              </span>
              <span className="text-base font-bold">{h.temperatureF}°</span>
              <span className={wind === "windy" ? "font-bold text-alert" : "text-ink-2"}>
                {h.windMph} mph
              </span>
              {h.precipChance >= 20 && <span className="font-medium">{h.precipChance}%</span>}
            </li>
          );
        })}
      </ol>
      {hours.some((h) => h.precipChance >= 20) && (
        <p className="px-4 pt-2 text-sm text-ink-2">Percentages are the chance of rain or snow.</p>
      )}
    </section>
  );
}

function About({
  slug,
  name,
  city,
  info,
  bookingUrl,
}: {
  slug: string;
  name: string;
  city: string;
  info: CourseInfo | null;
  bookingUrl: string;
}) {
  const p = getProfile(slug);
  const facts = [
    p?.holes && ["Holes", p.holes],
    p?.par && ["Par", p.par],
    p?.yardage && ["Yards", p.yardage.toLocaleString("en-US")],
    p?.slope && ["Slope", p.slope],
    p?.style && ["Style", p.style],
    p?.walkable && ["Walking", p.walkable],
    p?.designer && ["Designer", p.designer],
    p?.opened && ["Opened", p.opened],
  ].filter(Boolean) as [string, string | number][];
  const blurb = p?.notes ?? info?.summary;
  const out = "flex min-h-12 items-center justify-between font-semibold text-link";

  return (
    <section className="bg-sheet p-4 lg:rounded-xl">
      <h2 className="wide font-bold">About the course</h2>
      {blurb && <p className="mt-1 max-w-prose leading-relaxed">{blurb}</p>}
      {facts.length > 0 && (
        <dl className="mt-3 grid grid-cols-2 gap-x-6">
          {facts.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b border-line py-2">
              <dt className="text-ink-2">{k}</dt>
              <dd className="text-right font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      {info?.reviews?.length ? (
        <div className="mt-4">
          <h3 className="font-semibold">
            {info.rating.toFixed(1)} from {info.reviewCount.toLocaleString("en-US")} Google reviews
          </h3>
          <ul className="mt-2 flex flex-col gap-3">
            {info.reviews.map((r, i) => (
              <li key={i}>
                <p className="line-clamp-4">{r.text}</p>
                <p className="text-sm text-ink-2">
                  {r.author}, {Math.round(r.rating)} of 5, {r.when}
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <ul className="mt-2 divide-y divide-line">
        <li>
          <a href={bookingUrl} target="_blank" rel="noopener noreferrer" className={out}>
            Course booking page <Icon name="out" className="h-4 w-4" />
          </a>
        </li>
        <li>
          <a
            href={info?.mapsUrl ?? mapsUrl(name, city)}
            target="_blank"
            rel="noopener noreferrer"
            className={out}
          >
            Directions and reviews on Google Maps <Icon name="out" className="h-4 w-4" />
          </a>
        </li>
      </ul>
    </section>
  );
}
