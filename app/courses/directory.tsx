"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { DAYS_AHEAD, useMounted } from "@/lib/filters";
import { useDays } from "@/lib/days";
import { addDays, distanceMiles, formatDateLabel, plural } from "@/lib/format";
import { useLocation } from "@/lib/location";
import { useUtahNow, withoutPast } from "@/lib/now";
import { REGIONS, regionOf } from "@/lib/regions";
import { groupTimes } from "@/lib/search";
import { SettingsButton } from "@/app/components/settings-button";
import { COLUMN, Screen } from "@/app/components/frame";
import { useStarred } from "@/app/components/hooks";
import { Icon } from "@/app/components/icons";
import { StarButton } from "@/app/components/star-button";

interface Entry {
  slug: string;
  name: string;
  city: string;
  county: string;
  lat: number;
  lon: number;
}

/** Every course the app covers, open or not. */
export function CourseDirectory({ courses }: { courses: Entry[] }) {
  const mounted = useMounted();
  const now = useUtahNow();
  const days = useDays(now.date, now.date);
  const { coords } = useLocation();
  const starred = useStarred();
  const [typed, setTyped] = useState("");

  /** The first day each course has a time left, and how many. */
  const opening = useMemo(() => {
    const out = new Map<string, { date: string; times: number } | "unread">();
    if (!mounted) return out;
    for (let i = 0; i < DAYS_AHEAD; i++) {
      const date = addDays(now.date, i);
      for (const c of days.get(date)?.file?.courses ?? []) {
        const known = out.get(c.slug);
        if (known && known !== "unread") continue;
        if (c.error) out.set(c.slug, "unread");
        const times = groupTimes(withoutPast(c.slots, date, now)).length;
        if (times) out.set(c.slug, { date, times });
      }
    }
    return out;
  }, [mounted, days, now]);
  // Only say "nothing" once every day has been looked at.
  const complete =
    mounted &&
    Array.from({ length: DAYS_AHEAD }, (_, i) => days.get(addDays(now.date, i))?.file).every(Boolean);

  const needle = typed.trim().toLowerCase();
  const shown = courses
    .filter((c) => `${c.name} ${c.city} ${c.county} county`.toLowerCase().includes(needle))
    .sort((a, b) => a.name.localeCompare(b.name));
  const groups = [
    { name: "Starred", items: shown.filter((c) => starred.has(c.slug)) },
    ...REGIONS.map((r) => ({
      name: r.name,
      items: shown.filter((c) => !starred.has(c.slug) && regionOf(c.county)?.id === r.id),
    })),
  ].filter((g) => g.items.length > 0);

  return (
    <Screen
      title={
        <div className="flex h-12 items-center justify-between px-4">
          <h1 className="wide text-xl font-extrabold">Courses</h1>
          <SettingsButton />
        </div>
      }
      pinned={
        <div className="on-night bg-night">
          <label className={`${COLUMN} relative block px-4 pb-3`}>
            <span className="sr-only">Find a course</span>
            <Icon name="search" className="absolute left-7 top-3.5 h-5 w-5 text-ink-2" />
            <input
              type="search"
              value={typed}
              onChange={(e) => {
                setTyped(e.target.value);
                window.scrollTo({ top: 0 });
              }}
              placeholder={`Find one of ${courses.length} courses`}
              autoComplete="off"
              enterKeyHint="search"
              className="h-12 w-full rounded-lg bg-sheet pl-10 pr-3 text-[max(1rem,16px)] text-ink placeholder:text-ink-2"
            />
          </label>
        </div>
      }
    >
      <div className={COLUMN}>
        {groups.length === 0 && (
          <p className="px-4 py-10 text-center text-ink-2">No course or city matches “{typed.trim()}”.</p>
        )}
        {groups.map((g) => (
          <section key={g.name} className="mb-1.5 bg-sheet pb-1 lg:mt-3 lg:rounded-xl">
            <h2 className="wide px-4 pb-1 pt-4 font-bold">{g.name}</h2>
            <ul className="lg:grid lg:grid-cols-2">
              {g.items.map((c) => {
                const open = opening.get(c.slug);
                return (
                  <li key={c.slug} className="flex items-center pr-4">
                    <StarButton slug={c.slug} name={c.name} className="ml-1 text-ink-2" />
                    <Link
                      href={`/course/${c.slug}/${
                        open && open !== "unread" && open.date !== now.date ? `?date=${open.date}` : ""
                      }`}
                      prefetch={false}
                      className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-1.5"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{c.name}</span>
                        <span className="block truncate text-sm text-ink-2">
                          {c.city}
                          {coords &&
                            `, ${Math.round(distanceMiles(coords.lat, coords.lon, c.lat, c.lon))} mi`}
                        </span>
                      </span>
                      {open === "unread" ? (
                        <span className="narrow shrink-0 text-right text-sm text-ink-2">
                          Couldn&apos;t check
                        </span>
                      ) : open ? (
                        <span className="narrow shrink-0 text-right text-sm leading-tight">
                          <span className="block font-bold">{formatDateLabel(open.date, now.date)}</span>
                          <span className="text-ink-2">{plural(open.times, "time")}</span>
                        </span>
                      ) : (
                        complete && (
                          <span className="narrow shrink-0 text-right text-sm leading-tight text-ink-2">
                            None in the
                            <br />
                            next {DAYS_AHEAD} days
                          </span>
                        )
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </Screen>
  );
}
