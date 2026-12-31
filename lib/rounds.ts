/**
 * Tee times you've opened, and the ones you say you booked.
 *
 * WHY THIS IS MANUAL, and can't be otherwise.
 *
 * GolfUtah hands you off to the course's own checkout and never hears
 * what happened there — no callback, no confirmation, no shared session.
 * So an automatic "your booked rounds" list is not something this app is
 * withholding for effort reasons; it has no way to know.
 *
 * What it does know is which tee time you tapped. That turns out to be
 * most of the value: tapping a slot records it as an intent, and one tap
 * confirms it as booked. You get a round history and a reminder of what
 * you were looking at, without pretending to an integration that doesn't
 * exist.
 *
 * Everything stays on the device.
 */

const KEY = "golfutah:rounds";

export interface Round {
  /** Stable across a rebuild: course, day and time identify a slot. */
  id: string;
  courseSlug: string;
  courseName: string;
  date: string; // YYYY-MM-DD
  time: string; // "HH:mm"
  holes: number;
  price: number | null;
  bookingUrl: string;
  /** Set when the golfer confirms they went through with it. */
  booked: boolean;
  /** When it was first tapped, for ordering and pruning. */
  savedAt: string;
}

const EMPTY: Round[] = [];

/** Enough to be a history without growing without bound. */
const MAX_ROUNDS = 100;

function read(): Round[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as Round[]) : EMPTY;
    return Array.isArray(parsed) ? parsed : EMPTY;
  } catch {
    return EMPTY;
  }
}

/**
 * Drops the oldest times only looked at. A round marked booked is never
 * dropped to make room: this is the only record of it.
 */
export function trim(rounds: Round[]): Round[] {
  let spare = rounds.length - MAX_ROUNDS;
  if (spare <= 0) return rounds;
  return rounds
    .slice()
    .reverse()
    .filter((r) => r.booked || spare-- <= 0)
    .reverse();
}

const store = {
  listeners: new Set<() => void>(),
  raw: null as string | null,
  parsed: EMPTY as Round[],

  subscribe(listener: () => void) {
    store.listeners.add(listener);
    window.addEventListener("storage", listener);
    return () => {
      store.listeners.delete(listener);
      window.removeEventListener("storage", listener);
    };
  },

  /**
   * Cached against the raw string: useSyncExternalStore compares
   * snapshots by reference, and re-parsing on every read would hand it a
   * new array each time and spin.
   */
  getSnapshot(): Round[] {
    let raw: string | null;
    try {
      raw = localStorage.getItem(KEY);
    } catch {
      return store.parsed;
    }
    if (raw !== store.raw) {
      store.raw = raw;
      store.parsed = read();
    }
    return store.parsed;
  },

  getServerSnapshot(): Round[] {
    return EMPTY;
  },

  write(next: Round[]) {
    try {
      localStorage.setItem(KEY, JSON.stringify(trim(next)));
    } catch {
      // Full or blocked. Booking has to go on working regardless.
      return;
    }
    store.raw = null;
    store.listeners.forEach((listener) => listener());
  },

  /** Called when a tee time is opened. Idempotent per slot. */
  remember(round: Omit<Round, "booked" | "savedAt">) {
    const current = store.getSnapshot();
    const known = current.find((r) => r.id === round.id);
    if (known) {
      // Looked at again before booking: keep the price and link that hold now.
      if (!known.booked && (known.price !== round.price || known.bookingUrl !== round.bookingUrl)) {
        const { price, bookingUrl } = round;
        store.write(current.map((r) => (r === known ? { ...r, price, bookingUrl } : r)));
      }
      return;
    }
    store.write([{ ...round, booked: false, savedAt: new Date().toISOString() }, ...current]);
  },

  /**
   * Corrects the recorded time. The usual case is booking 8:30 after
   * tapping 8:00 — the course and day are right, the slot moved. The id
   * is left alone so the entry keeps its identity rather than
   * duplicating.
   */
  setTime(id: string, time: string) {
    store.write(store.getSnapshot().map((r) => (r.id === id ? { ...r, time } : r)));
  },

  setBooked(id: string, booked: boolean) {
    store.write(store.getSnapshot().map((r) => (r.id === id ? { ...r, booked } : r)));
  },

  remove(id: string) {
    store.write(store.getSnapshot().filter((r) => r.id !== id));
  },
};

export const roundsStore = store;

/**
 * The booking page someone was just sent to, so the app can ask how it
 * went when they come back. Asked once: an unanswered question isn't
 * repeated, and the time stays under "Looked at" either way.
 */
const ASK_KEY = "golfutah:ask";

export function askAbout(id: string) {
  try {
    localStorage.setItem(ASK_KEY, JSON.stringify({ id, at: Date.now() }));
  } catch {
    // Not asked, then.
  }
}

export function takeQuestion(): Round | null {
  try {
    const raw = localStorage.getItem(ASK_KEY);
    if (!raw) return null;
    const { id, at } = JSON.parse(raw) as { id: string; at: number };
    // Back within a couple of seconds is a mis-tap or a blocked popup.
    if (Date.now() - at < 4000) return null;
    localStorage.removeItem(ASK_KEY);
    if (Date.now() - at > 6 * 60 * 60 * 1000) return null;
    return store.getSnapshot().find((r) => r.id === id && !r.booked) ?? null;
  } catch {
    return null;
  }
}

/** A slot's stable identity, independent of how the data was rebuilt. */
export function roundId(courseSlug: string, date: string, time: string, holes: number): string {
  return `${courseSlug}:${date}:${time}:${holes}`;
}
