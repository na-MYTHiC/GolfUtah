"use client";

/**
 * Where the phone is, for distances. Kept on the device.
 *
 * Never asks unprompted. A saved position is refreshed on open only when
 * permission has already been given.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

export interface Coords {
  lat: number;
  lon: number;
}

const KEY = "golfutah:coords";

/** About 11 metres. Finer than that is GPS noise, not movement. */
const round = (n: number) => Math.round(n * 1e4) / 1e4;

const listeners = new Set<() => void>();
let raw: string | null = null;
let parsed: Coords | null = null;

const store = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    window.addEventListener("storage", listener);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", listener);
    };
  },
  getSnapshot(): Coords | null {
    let next: string | null = null;
    try {
      next = localStorage.getItem(KEY);
    } catch {
      return parsed;
    }
    if (next !== raw) {
      raw = next;
      try {
        const value = next ? JSON.parse(next) : null;
        parsed = Number.isFinite(value?.lat) && Number.isFinite(value?.lon) ? value : null;
      } catch {
        parsed = null;
      }
    }
    return parsed;
  },
  write(coords: Coords | null) {
    try {
      if (coords) {
        localStorage.setItem(KEY, JSON.stringify({ lat: round(coords.lat), lon: round(coords.lon) }));
      } else localStorage.removeItem(KEY);
    } catch {
      parsed = coords;
    }
    listeners.forEach((l) => l());
  },
};

const position = () =>
  new Promise<Coords>((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      reject,
      { maximumAge: 0, timeout: 10_000 }
    )
  );

async function allowedAlready(): Promise<boolean> {
  if (!navigator.geolocation) return false;
  try {
    const status = await navigator.permissions?.query({ name: "geolocation" });
    if (status) return status.state === "granted";
  } catch {
    // Older Safari can't say. A saved position means it was allowed once.
  }
  return store.getSnapshot() != null;
}

export type LocateState = "idle" | "asking" | "failed";

export function useLocation() {
  const coords = useSyncExternalStore(store.subscribe, store.getSnapshot, () => null);
  const [state, setState] = useState<LocateState>("idle");

  /** Asks, prompting if needed. Resolves to whether there's a position. */
  const locate = useCallback(async (): Promise<boolean> => {
    if (!navigator.geolocation) {
      setState("failed");
      return false;
    }
    setState("asking");
    try {
      store.write(await position());
      setState("idle");
      return true;
    } catch {
      setState("failed");
      return false;
    }
  }, []);

  const forget = useCallback(() => store.write(null), []);
  return { coords, state, locate, forget };
}

/** Keeps a saved position current. Mounted once, in the layout. */
export function useLocationRefresh() {
  useEffect(() => {
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      // Only for someone who has a position saved. Granting it to the
      // browser once and then choosing "forget" means forget.
      if (!store.getSnapshot() || !(await allowedAlready())) return;
      try {
        const fresh = await position();
        if (store.getSnapshot()) store.write(fresh);
      } catch {
        // No fix right now; the last one stands.
      }
    };
    void refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);
}
