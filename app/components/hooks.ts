"use client";

import { useEffect, useMemo, useReducer, useState, useSyncExternalStore } from "react";
import { favoritesStore } from "@/lib/favorites";
import { loadWeather } from "@/lib/weather";
import { readAt, type DayFile, type StaticCourse, type StaticSlot } from "@/lib/static-data";

export function useStarred(): ReadonlySet<string> {
  const slugs = useSyncExternalStore(
    favoritesStore.subscribe,
    favoritesStore.getSnapshot,
    favoritesStore.getServerSnapshot
  );
  return useMemo(() => new Set(slugs), [slugs]);
}

/** Loads the day's forecast for these courses; read it with weatherFor(). */
export function useWeather(courses: StaticCourse[] | undefined, date: string) {
  const [, arrived] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!courses?.length) return;
    let live = true;
    void loadWeather(courses, date).then(() => live && arrived());
    return () => {
      live = false;
    };
  }, [courses, date]);
}

/** Booking systems that answer a phone directly. See lib/live.ts. */
const LIVE = new Set(["MEMBERSPORTS", "TEEITUP"]);
/** How often a course left on screen is asked again. */
const LIVE_EVERY_MS = 2 * 60 * 1000;

/**
 * A course as it stands now: the published copy, or its booking system's
 * own answer where a phone may ask for one and got it. Whichever was read
 * last wins, so a slow or failed check costs nothing.
 */
export function useCurrent(
  published: StaticCourse | undefined,
  file: DayFile | null | undefined,
  date: string
): { course: StaticCourse | undefined; at: string | undefined; live: boolean } {
  const [answer, setAnswer] = useState<{ key: string; at: string; slots: StaticSlot[] } | null>(null);
  const { platform = "", id = "", name = "" } = published ?? {};
  const key = `${id} ${date}`;

  useEffect(() => {
    if (!id || !LIVE.has(platform)) return;
    let current = true;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const slots = await import("@/lib/live")
        .then((m) => m.fetchLiveSlots(platform, id, name, date))
        .catch(() => null);
      if (current && slots) setAnswer({ key: `${id} ${date}`, at: new Date().toISOString(), slots });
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

  const stamp = readAt(published, file);
  const live = answer?.key === key && (!stamp || answer.at > stamp);
  const course = useMemo(
    () =>
      published && live && answer
        ? { ...published, slots: answer.slots, error: undefined, partial: false }
        : published,
    [published, live, answer]
  );
  return { course, at: live ? answer?.at : stamp, live };
}
