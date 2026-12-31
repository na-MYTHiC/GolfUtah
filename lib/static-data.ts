/**
 * Browser-side loading of the JSON that scripts/build-data.ts publishes.
 *
 * THE TEE TIMES ARE NOT PART OF THE SITE. They're on the repository's
 * `data` branch, replaced every ten minutes by data.yml and read from
 * raw.githubusercontent.com. They used to be baked into the site, which
 * meant redeploying it ~140 times a day, and in December 2026 GitHub
 * Pages stopped serving those deploys: 855 of 947 reported success while
 * the live site went on showing times up to 22 hours old.
 *
 * The site still carries the copy from its last deploy. It's only used
 * when the branch can't be read or is itself behind, and whichever copy
 * is newer wins.
 */

/** Unset in development, where the local copy is the only one. */
const DATA_URL = process.env.NEXT_PUBLIC_DATA_URL ?? "";
const REMOTE_TIMEOUT_MS = 6000;

/** Past this the branch may be stuck, so the site's copy is worth a look. */
const SUSPECT_AGE_MS = 40 * 60 * 1000;

interface Stamped {
  generatedAt?: string;
}

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const resp = await fetch(url, {
      // Always asks, but a file that hasn't changed since this phone last
      // had it comes back as a few bytes saying so, not as the whole file.
      cache: "no-cache",
      signal: AbortSignal.timeout(REMOTE_TIMEOUT_MS),
    });
    return resp.ok ? ((await resp.json()) as T) : null;
  } catch {
    return null;
  }
}

const stamp = (file: Stamped | null) => (file?.generatedAt ? Date.parse(file.generatedAt) : 0);

async function loadPublished<T extends Stamped>(name: string): Promise<T | null> {
  const remote = DATA_URL ? await getJson<T>(`${DATA_URL}/${name}`) : null;
  if (remote && Date.now() - stamp(remote) < SUSPECT_AGE_MS) return remote;
  const local = await getJson<T>(assetPath(`/data/${name}`));
  return stamp(local) > stamp(remote) ? local : (remote ?? local);
}

export interface StaticSlot {
  time: string;
  holes: number;
  spots: number;
  price: number | null;
  /** Cart per player in cents, quoted separately from the green fee. */
  cart?: number;
  /** True when `price` already includes a cart. */
  withCart?: boolean;
  /** Rate class the price belongs to. */
  rate?: string;
  /** "Front" / "Back" when the platform reports it. */
  side?: string;
  /** Which of the club's courses, when it sells several. */
  layout?: string;
  url: string;
}

export interface StaticCourse {
  id: string;
  name: string;
  slug: string;
  city: string;
  county: string;
  platform: string;
  bookingUrl: string;
  lat: number;
  lon: number;
  rating?: { rating: number; reviewCount: number; mapsUrl?: string };
  slots: StaticSlot[];
  error?: string;
  /** Listing may be missing times — see build-data.ts. */
  partial?: boolean;
  /** Slots the platform returned before filtering. */
  returned?: number;
  /**
   * When this course was last read. One that couldn't be reached keeps
   * its last answer for up to six hours, inside a file stamped now.
   */
  fetchedAt?: string;
}

/** When this course's times were read, whatever the file around them says. */
export const readAt = (course: StaticCourse | undefined, file: DayFile | null | undefined) =>
  course?.fetchedAt ?? file?.generatedAt;

export interface DayFile {
  date: string;
  generatedAt: string;
  courses: StaticCourse[];
}

/** Pages serves the site from /<repo>/, so asset paths need the prefix. */
export function assetPath(path: string): string {
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return `${base}${path}`;
}

export function loadDay(date: string): Promise<DayFile | null> {
  return loadPublished<DayFile>(`${date}.json`);
}

/**
 * The copy of a day this phone kept from last time, if it's recent enough
 * to show while the current one is fetched. Anything older waits for the
 * network: a list that changes under your thumb is only worth it when most
 * of it will still be right.
 */
const KEPT_MS = 30 * 60 * 1000;

export async function keptDay(date: string): Promise<DayFile | null> {
  try {
    const name = `${date}.json`;
    const kept = await caches.match(DATA_URL ? `${DATA_URL}/${name}` : assetPath(`/data/${name}`));
    const file = kept ? ((await kept.json()) as DayFile) : null;
    return file && Date.now() - stamp(file) < KEPT_MS ? file : null;
  } catch {
    return null;
  }
}

/**
 * Ratings and reviews, keyed by course slug. Separate from the day files
 * because they're the same for every day and review text is bulky.
 * Absent entirely when no Places key was configured at build time.
 */
export interface CourseInfo {
  rating: number;
  reviewCount: number;
  mapsUrl?: string;
  summary?: string;
  reviews?: { rating: number; text: string; author: string; when: string }[];
}

export async function loadCourseInfo(): Promise<Record<string, CourseInfo>> {
  const file = await loadPublished<Stamped & { courses?: Record<string, CourseInfo> }>(
    "courses.json"
  );
  return file?.courses ?? {};
}
