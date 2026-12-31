"use client";

/**
 * Every day's tee times, held in memory and kept current.
 *
 * An app opened from the home screen is resumed, not reloaded: the same
 * page can sit there for days. So this refreshes when the app comes back
 * to the front, when the signal returns, and every few minutes while it's
 * being looked at. What's on screen stays until the newer copy lands.
 */
import { useEffect, useSyncExternalStore } from "react";
import { keptDay, loadDay, type DayFile } from "./static-data";
import { addDays } from "./format";
import { DAYS_AHEAD } from "./filters";

interface Held {
  file: DayFile | null;
  /** When it was fetched, as opposed to when it was published. */
  at: number;
}

/**
 * The day on screen is asked about often. All ten days are published
 * together, so the others are only fetched once some day turns out to be
 * newer than they are, and checking costs one small request, not ten.
 */
const REFRESH_AFTER_MS = 60 * 1000;
const CHECK_EVERY_MS = 2 * 60 * 1000;
/** Files published together are stamped within moments of each other. */
const SAME_BATCH_MS = 60 * 1000;
/** Fetched anyway after this, in case the day on screen is the stuck one. */
const OTHERS_AFTER_MS = 15 * 60 * 1000;

let days: ReadonlyMap<string, Held> = new Map();
const inFlight = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();

/** Shows the phone's own recent copy at once, until the current one lands. */
async function showKept(date: string) {
  const file = await keptDay(date);
  if (!file || days.get(date)?.file) return;
  // Not stamped as fetched: it's still due a refresh.
  days = new Map(days).set(date, { file, at: 0 });
  listeners.forEach((l) => l());
}

/** Also what "Try again" calls. */
export function fetchDay(date: string): Promise<void> {
  const pending = inFlight.get(date);
  if (pending) return pending;
  if (!days.get(date)?.file) void showKept(date);
  const request = loadDay(date).then((file) => {
    inFlight.delete(date);
    const held = days.get(date)?.file;
    // A failed refresh, or a cache handing back an older copy, never
    // replaces what's already showing.
    const keep = held && (!file || file.generatedAt < held.generatedAt);
    // A failure isn't stamped as fetched, so the next check tries again.
    const next = new Map(days);
    next.set(date, { file: keep ? held : file, at: file ? Date.now() : 0 });
    days = next;
    listeners.forEach((l) => l());
  });
  inFlight.set(date, request);
  return request;
}

const sinceFetched = (date: string) => Date.now() - (days.get(date)?.at ?? 0);
const stale = (date: string) => sinceFetched(date) > REFRESH_AFTER_MS;

const published = (held: Held | undefined) =>
  held?.file ? Date.parse(held.file.generatedAt) : 0;

/** Whether a day that isn't on screen has a newer copy waiting. */
function behind(date: string): boolean {
  if (!stale(date)) return false;
  if (sinceFetched(date) > OTHERS_AFTER_MS) return true;
  const newest = Math.max(...[...days.values()].map(published));
  return newest - published(days.get(date)) > SAME_BATCH_MS;
}

const EMPTY: ReadonlyMap<string, Held> = new Map();

/** All days held so far. Re-renders as each arrives. */
export function useDays(date: string, today: string): ReadonlyMap<string, Held> {
  const held = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => days,
    () => EMPTY
  );

  useEffect(() => {
    // The prerendered page has no clock; see lib/now.ts.
    if (today.startsWith("0000")) return;
    let live = true;

    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      if (stale(date)) await fetchDay(date);
      // Then the rest, for the day strip and for instant switching. One at
      // a time, so they never compete with the day being looked at.
      for (let i = 0; i < DAYS_AHEAD && live; i++) {
        const other = addDays(today, i);
        if (behind(other)) await fetchDay(other);
      }
    };

    void refresh();
    const timer = setInterval(refresh, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      live = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [date, today]);

  return held;
}
