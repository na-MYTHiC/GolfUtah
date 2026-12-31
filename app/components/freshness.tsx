"use client";

import { useSyncExternalStore } from "react";
import type { UtahNow } from "@/lib/now";

export function useOnline(): boolean {
  return useSyncExternalStore(
    (l) => {
      window.addEventListener("online", l);
      window.addEventListener("offline", l);
      return () => {
        window.removeEventListener("online", l);
        window.removeEventListener("offline", l);
      };
    },
    () => navigator.onLine,
    () => true
  );
}

/** Older than this and something upstream is stuck. */
const OLD_MS = 45 * 60 * 1000;

export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Denver",
  });
}

/** The clock time a course was read, if that was too long ago to pass over. */
export function oldSince(at: string | undefined, epochMs: number): string | null {
  return at && epochMs - Date.parse(at) > OLD_MS ? clockTime(at) : null;
}

/** When the times on screen were read, and whether to worry about it. */
export function Freshness({
  at,
  now,
  live = false,
}: {
  at?: string;
  now: UtahNow;
  live?: boolean;
}) {
  const online = useOnline();
  if (!at) return null;
  const age = now.epochMs - Date.parse(at);
  const old = age > OLD_MS;
  // A clock time alone would read as today's.
  const when =
    age > 20 * 60 * 60 * 1000
      ? new Date(at).toLocaleDateString("en-US", {
          weekday: "short", month: "short", day: "numeric", timeZone: "America/Denver",
        })
      : clockTime(at);
  if (!online) return <>Offline, times from {when}</>;
  if (live) return <>Live, {when}</>;
  return old ? <span className="font-semibold text-alert">Old times, from {when}</span> : <>Updated {when}</>;
}
