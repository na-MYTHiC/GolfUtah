"use client";

import { useEffect, useMemo, useReducer, useSyncExternalStore } from "react";
import { favoritesStore } from "@/lib/favorites";
import { loadWeather } from "@/lib/weather";
import type { StaticCourse } from "@/lib/static-data";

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
