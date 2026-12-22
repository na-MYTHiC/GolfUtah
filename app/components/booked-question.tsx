"use client";

import { useEffect, useState } from "react";
import { roundsStore, takeQuestion, type Round } from "@/lib/rounds";
import { formatTime } from "@/lib/format";

/**
 * Booking happens on the course's own site, which never reports back. So
 * when someone returns from one, ask.
 */
export function BookedQuestion() {
  const [round, setRound] = useState<Round | null>(null);

  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== "visible") return;
      const asked = takeQuestion();
      if (asked) setRound(asked);
    };
    check();
    // An installed iPhone app shows the booking page as an overlay, and
    // closing one doesn't always announce itself.
    const timer = setInterval(check, 5000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, []);

  if (!round) return null;
  const answer = "min-h-11 flex-1 rounded-lg px-4 font-semibold";

  return (
    <div
      role="status"
      className="on-night fixed inset-x-3 z-40 mx-auto max-w-md rounded-2xl border border-chip-2 bg-chip p-4 text-ink"
      style={{ bottom: "calc(4.25rem + var(--safe-bottom))" }}
    >
      <p className="font-semibold">
        Did you book {formatTime(round.time)} at {round.courseName}?
      </p>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => {
            roundsStore.setBooked(round.id, true);
            setRound(null);
          }}
          className={`${answer} bg-accent text-on-accent`}
        >
          Yes, add it
        </button>
        <button
          type="button"
          onClick={() => setRound(null)}
          className={`${answer} bg-chip-2 text-ink`}
        >
          No
        </button>
      </div>
    </div>
  );
}
