/**
 * Turns a day's raw slots into what the screen shows.
 *
 * Pure functions with no browser in them, so they can be tested directly
 * (scripts/test-search.ts).
 */
import type { StaticCourse, StaticSlot } from "./static-data";
import type { Filters } from "./filters";
import { distanceMiles, toMinutes } from "./format";
import { isPast, type UtahNow } from "./now";
import { findCity } from "./utah-places";
import { inTheDark, sunTimes } from "./sun";
import { regionOf } from "./regions";
import { daylight } from "./weather";
import type { Coords } from "./location";

/**
 * One tee time at one course. The booking systems list 9 and 18 holes at
 * the same minute as separate slots; to a golfer that's one time with a
 * choice, so they're one entry with several options.
 */
export interface TeeTime {
  time: string;
  options: StaticSlot[];
  /** The most room any option has. */
  spots: number;
  low: number | null;
  high: number | null;
}

export interface CourseResult {
  course: StaticCourse;
  distance?: number;
  times: TeeTime[];
}

export function groupTimes(slots: StaticSlot[]): TeeTime[] {
  const byTime = new Map<string, StaticSlot[]>();
  for (const slot of slots) {
    const options = byTime.get(slot.time) ?? [];
    // Two courses on one sheet can offer the same thing at the same
    // minute. That's one choice; keep whichever has more room.
    const twin = options.findIndex(
      (o) =>
        o.holes === slot.holes && o.side === slot.side && o.price === slot.price &&
        o.cart === slot.cart && o.withCart === slot.withCart && o.rate === slot.rate
    );
    if (twin < 0) options.push(slot);
    else if (slot.spots > options[twin].spots) options[twin] = slot;
    byTime.set(slot.time, options);
  }
  return [...byTime]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([time, options]) => {
      const prices = options.flatMap((o) => (o.price == null ? [] : [o.price]));
      return {
        time,
        options: options.sort(
          (a, b) => a.holes - b.holes || (a.price ?? Infinity) - (b.price ?? Infinity)
        ),
        spots: Math.max(...options.map((o) => o.spots)),
        low: prices.length ? Math.min(...prices) : null,
        high: prices.length ? Math.max(...prices) : null,
      };
    });
}

/**
 * How a tapped tee time stands in newer data: each option as it is now, or
 * null where it's no longer on sale.
 */
export function optionsNow(picked: TeeTime, slots: StaticSlot[]): (StaticSlot | null)[] {
  const roomiest = (found: StaticSlot[]) =>
    found.reduce<StaticSlot | null>((best, s) => (!best || s.spots > best.spots ? s : best), null);
  const open = slots.filter((s) => s.time === picked.time && s.spots > 0);
  const sameRound = (a: StaticSlot, b: StaticSlot) =>
    a.holes === b.holes && a.side === b.side && (!a.layout || !b.layout || a.layout === b.layout);
  const sameOffer = (a: StaticSlot, b: StaticSlot) =>
    sameRound(a, b) && a.price === b.price && a.rate === b.rate && a.withCart === b.withCart;
  return picked.options.map(
    (was) =>
      roomiest(open.filter((s) => sameOffer(s, was))) ??
      // The price moved. Not one that belongs to another option, though.
      roomiest(open.filter((s) => sameRound(s, was) && !picked.options.some((o) => sameOffer(o, s))))
  );
}

/** Everything about a slot except when it is. */
function slotFits(slot: StaticSlot, f: Filters): boolean {
  if (slot.spots < f.players) return false;
  if (f.holes && slot.holes !== f.holes) return false;
  // A price limit drops unpriced slots: better left out than assumed cheap.
  if (f.maxPrice != null && (slot.price == null || slot.price > f.maxPrice * 100)) return false;
  return true;
}

/** Starts after sunrise, and by the slot sheet's own rule ends in usable light. */
function inLight(slot: StaticSlot, sun: { sunrise: string; sunset: string }): boolean {
  return !inTheDark(slot.time, sun) && !daylight(sun.sunset, slot.time, slot.holes)?.short;
}

export function inWindow(time: string, f: Pick<Filters, "from" | "to">): boolean {
  return (!f.from || time >= f.from) && (!f.to || time <= f.to);
}

export interface Origin extends Coords {
  /** The city, or null for the phone's own position. */
  city: string | null;
}

/** A city that was asked for beats the phone's position. */
export function originFor(f: Filters, coords: Coords | null): Origin | null {
  const city = f.near ? findCity(f.near) : undefined;
  if (city) return { lat: city.lat, lon: city.lon, city: city.name };
  return coords ? { ...coords, city: null } : null;
}

function placeFits(
  course: StaticCourse,
  f: Filters,
  distance: number | undefined,
  starred: ReadonlySet<string>
): boolean {
  if (f.starred && !starred.has(course.slug)) return false;
  if (f.region && regionOf(course.county)?.id !== f.region) return false;
  if (f.county && course.county !== f.county) return false;
  if (f.radius != null && distance != null && distance > f.radius) return false;
  if (f.q && !`${course.name} ${course.city}`.toLowerCase().includes(f.q.trim().toLowerCase())) {
    return false;
  }
  return true;
}

export interface Search {
  results: CourseResult[];
  /** Matches ignoring the time window, for drawing the day around it. */
  allDay: CourseResult[];
  /** Courses in the chosen place with times left, none of which fit. */
  filteredOut: StaticCourse[];
  /** In the chosen place, with no times left to show. */
  quiet: StaticCourse[];
  /** Couldn't be read this time. */
  unreachable: StaticCourse[];
}

export function search(
  courses: StaticCourse[],
  date: string,
  f: Filters,
  now: UtahNow,
  origin: Coords | null,
  starred: ReadonlySet<string>
): Search {
  const out: Search = { results: [], allDay: [], filteredOut: [], quiet: [], unreachable: [] };

  for (const course of courses) {
    const distance = origin
      ? distanceMiles(origin.lat, origin.lon, course.lat, course.lon)
      : undefined;
    if (!placeFits(course, f, distance, starred)) continue;

    const left = course.slots.filter((s) => !isPast(date, s.time, now));
    if (left.length === 0) {
      (course.error ? out.unreachable : out.quiet).push(course);
      continue;
    }
    const sun = f.light ? sunTimes(date, course.lat, course.lon) : null;
    const day = groupTimes(left.filter((s) => slotFits(s, f) && (!sun || inLight(s, sun))));
    if (day.length > 0) out.allDay.push({ course, distance, times: day });
    const times = day.filter((t) => inWindow(t.time, f));
    if (times.length > 0) out.results.push({ course, distance, times });
    else out.filteredOut.push(course);
  }

  const perHole = (r: CourseResult) =>
    Math.min(
      ...r.times.flatMap((t) => t.options.map((o) => (o.price == null ? Infinity : o.price / o.holes)))
    );
  // Some sheets sell every slot on the clock, winter evenings included.
  const sun = sunTimes(date);
  const allDark = new Set(
    out.results.filter((r) => r.times.every((t) => inTheDark(t.time, sun))).map((r) => r.course.slug)
  );
  // Starred first, whatever the order: most people play the same few.
  // Courses with only dark times left go last.
  out.results.sort((a, b) => {
    const star = Number(starred.has(b.course.slug)) - Number(starred.has(a.course.slug));
    if (star) return star;
    const dark = Number(allDark.has(a.course.slug)) - Number(allDark.has(b.course.slug));
    if (dark) return dark;
    if (f.sort === "price") {
      const pa = perHole(a);
      const pb = perHole(b);
      if (pa !== pb) return pa - pb;
    }
    return (
      (a.distance ?? 0) - (b.distance ?? 0) || a.course.name.localeCompare(b.course.name)
    );
  });
  return out;
}

export const countTimes = (results: CourseResult[]) =>
  results.reduce((n, r) => n + r.times.length, 0);

/**
 * How many courses have a time in each half hour, for the day ribbon.
 * Courses rather than times, by default: one sheet with a time every eight minutes
 * would otherwise drown out everybody else's.
 */
export function busyness(
  results: CourseResult[],
  start: number,
  end: number,
  step = 30,
  unit: "course" | "time" = "course"
): number[] {
  const bins = new Array(Math.ceil((end - start) / step)).fill(0) as number[];
  for (const r of results) {
    const hits = r.times.map((t) =>
      Math.min(bins.length - 1, Math.max(0, Math.floor((toMinutes(t.time) - start) / step)))
    );
    for (const i of unit === "course" ? new Set(hits) : hits) bins[i]++;
  }
  return bins;
}
