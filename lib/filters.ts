"use client";

/**
 * What someone is looking for, kept in the URL so a search can be shared
 * and survives a refresh.
 *
 * Written with history.replaceState rather than the router. The router
 * fetches a server payload for every change, which on this static site
 * meant a request per filter tap and a browser error page when offline.
 * Next keeps useSearchParams in step with replaceState.
 */
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { addDays } from "./format";
import { useUtahNow } from "./now";
import { PREFS_KEY } from "./boot";

/** How far ahead tee times are published; matches build-data.ts --days. */
export const DAYS_AHEAD = 10;

export interface Filters {
  date: string;
  players: number;
  holes: 9 | 18 | null;
  /** Tee-off window, "HH:mm", either end open when null. Inclusive. */
  from: string | null;
  to: string | null;
  /** Dollars. */
  maxPrice: number | null;
  /** Only rounds that start after sunrise and finish before dark. */
  light: boolean;
  /** A city to measure from. Empty means the phone's location, if known. */
  near: string;
  radius: number | null;
  region: string;
  county: string;
  q: string;
  starred: boolean;
  sort: "nearest" | "price";
  view: "course" | "time" | "map";
}

/** Everything but the day and how it's displayed. */
export const NO_FILTERS: Partial<Filters> = {
  players: 1,
  holes: null,
  from: null,
  to: null,
  maxPrice: null,
  light: false,
  near: "",
  radius: null,
  region: "",
  county: "",
  q: "",
  starred: false,
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Links shared before v100 named a part of the day instead of a window. */
const OLD_WHEN: Record<string, [string | null, string | null]> = {
  morning: [null, "11:59"],
  midday: ["12:00", "16:59"],
  evening: ["17:00", null],
};

const positive = (raw: string | null): number | null => {
  const n = Number(raw);
  return raw && Number.isFinite(n) && n > 0 ? n : null;
};

/** Never trusts the URL: anything malformed or out of range is ignored. */
export function parseFilters(params: URLSearchParams, today: string): Filters {
  const old = OLD_WHEN[params.get("when") ?? ""] ?? [null, null];
  const time = (key: string, fallback: string | null) => {
    const raw = params.get(key) ?? "";
    return TIME.test(raw) ? raw : fallback;
  };
  const date = params.get("date") ?? "";
  const view = params.get("view");
  const holes = Number(params.get("holes"));
  // Older links repeat the chosen place as search text, which would then
  // hide every course nearby that isn't named after it.
  const near = params.get("near") ?? "";
  const county = params.get("county") ?? "";
  const q = params.get("q") ?? "";
  const repeats = county || (near && q.toLowerCase() === near.toLowerCase());

  return {
    // A day outside the published range has nothing to show, and is
    // usually an old link or yesterday's tab.
    date: date >= today && date <= addDays(today, DAYS_AHEAD - 1) ? date : today,
    players: Math.min(4, Math.max(1, Math.round(Number(params.get("players")) || 1))),
    holes: holes === 9 || holes === 18 ? holes : null,
    from: time("from", old[0]),
    to: time("to", old[1]),
    maxPrice: positive(params.get("maxPrice")),
    light: params.get("light") === "1",
    near,
    radius: positive(params.get("radius")),
    region: params.get("region") ?? "",
    county,
    q: repeats ? "" : q,
    starred: params.get("starred") === "1",
    sort: params.get("sort") === "price" ? "price" : "nearest",
    view: view === "time" || view === "map" ? view : "course",
  };
}

/** Only what differs from the default, so an unfiltered link stays short. */
export function toQuery(f: Filters, today: string): string {
  const p = new URLSearchParams();
  if (f.date !== today) p.set("date", f.date);
  if (f.players > 1) p.set("players", String(f.players));
  if (f.holes) p.set("holes", String(f.holes));
  if (f.from) p.set("from", f.from);
  if (f.to) p.set("to", f.to);
  if (f.maxPrice) p.set("maxPrice", String(f.maxPrice));
  if (f.light) p.set("light", "1");
  if (f.near) p.set("near", f.near);
  if (f.radius) p.set("radius", String(f.radius));
  if (f.region) p.set("region", f.region);
  if (f.county) p.set("county", f.county);
  if (f.q) p.set("q", f.q);
  if (f.starred) p.set("starred", "1");
  if (f.sort !== "nearest") p.set("sort", f.sort);
  if (f.view !== "course") p.set("view", f.view);
  const query = p.toString();
  return query ? `?${query}` : "";
}

/**
 * The search as it was last left, so opening the app from the home
 * screen, or coming back to it from another tab of the app, picks up
 * where you were. The day and the time window are left out: those belong
 * to one particular plan, and finding them still set tomorrow is a trap.
 */

function savePrefs(f: Filters, today: string) {
  try {
    const query = toQuery({ ...f, date: today, from: null, to: null, q: "" }, today);
    if (query) localStorage.setItem(PREFS_KEY, query);
    else localStorage.removeItem(PREFS_KEY);
  } catch {
    // Storage blocked: the search just isn't remembered.
  }
}

/** @param remember Whether changes made here become the saved search. */
export function useFilters(remember = false) {
  const params = useSearchParams();
  const now = useUtahNow();
  const today = now.date;

  const filters = useMemo(
    () => parseFilters(new URLSearchParams(params.toString()), today),
    [params, today]
  );

  const set = useCallback(
    (change: Partial<Filters>) => {
      // From the address bar, not from this render's copy: two changes in
      // one tick would otherwise lose the first.
      const next = {
        ...parseFilters(new URLSearchParams(location.search), today),
        ...change,
      };
      history.replaceState(null, "", location.pathname + toQuery(next, today));
      if (remember) savePrefs(next, today);
    },
    [today, remember]
  );

  return { filters, set, today, now, query: toQuery(filters, today) };
}

/** False while prerendering and hydrating, when no real clock is known. */
export function useMounted(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
}
