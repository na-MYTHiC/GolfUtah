"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { roundsStore, type Round } from "@/lib/rounds";
import { formatDateLabel, formatPrice, formatTime } from "@/lib/format";
import { isPast, useUtahNow } from "@/lib/now";
import { lastSearch } from "@/lib/trail";
import { saveToCalendar } from "@/lib/calendar";
import { mapsUrl } from "@/lib/booking";
import { useMounted } from "@/lib/filters";
import { SettingsButton } from "@/app/components/settings-button";
import { COLUMN, Screen } from "@/app/components/frame";
import { Icon } from "@/app/components/icons";
import { Sheet } from "@/app/components/sheet";

const soonest = (a: Round, b: Round) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`);

/** Rounds booked, rounds considered, rounds played. Kept on the phone. */
export function Rounds() {
  const mounted = useMounted();
  const router = useRouter();
  const now = useUtahNow();
  const rounds = useSyncExternalStore(
    roundsStore.subscribe,
    roundsStore.getSnapshot,
    roundsStore.getServerSnapshot
  );
  const [openId, setOpenId] = useState<string | null>(null);
  const open = rounds.find((r) => r.id === openId);

  const ahead = rounds.filter((r) => !isPast(r.date, r.time, now)).sort(soonest);
  const past = rounds.filter((r) => isPast(r.date, r.time, now)).sort(soonest).reverse();
  const groups = [
    { name: "Booked", items: ahead.filter((r) => r.booked) },
    { name: "Looked at, not marked booked", items: ahead.filter((r) => !r.booked) },
    { name: "Played", items: past.filter((r) => r.booked) },
    { name: "Looked at before", items: past.filter((r) => !r.booked) },
  ].filter((g) => g.items.length > 0);

  return (
    <Screen
      title={
        <div className="flex h-12 items-center justify-between px-4">
          <h1 className="wide text-xl font-extrabold">My rounds</h1>
          <SettingsButton />
        </div>
      }
    >
      <div className={COLUMN}>
        {mounted && rounds.length === 0 && (
          <div className="px-4 py-12 text-center">
            <p className="wide text-lg font-bold">No rounds yet</p>
            <p className="mx-auto mt-1 max-w-prose text-ink-2">
              When you book a time from GolfUtah, it&apos;s kept here with directions and a calendar
              entry.
            </p>
            <Link
              href="/"
              onClick={(e) => {
                // With the search as it was left, like the tab.
                if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                e.preventDefault();
                router.push(`/${lastSearch()}`);
              }}
              className="mt-4 inline-flex min-h-11 items-center rounded-lg bg-accent px-4 font-bold text-on-accent"
            >
              Find a tee time
            </Link>
          </div>
        )}
        {mounted &&
          groups.map((g) => (
            <section key={g.name} className="mb-1.5 bg-sheet pb-1 lg:mt-3 lg:rounded-xl">
              <h2 className="wide px-4 pb-1 pt-4 font-bold">{g.name}</h2>
              <ul className="divide-y divide-line">
                {g.items.map((r) => (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => setOpenId(r.id)}
                      className="flex min-h-16 w-full items-center gap-4 px-4 py-2 text-left active:bg-chip"
                    >
                      <span className="narrow w-20 shrink-0 leading-tight">
                        <span className="block text-sm text-ink-2">
                          {formatDateLabel(r.date, now.date)}
                        </span>
                        <span className="block text-lg font-bold">{formatTime(r.time)}</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{r.courseName}</span>
                        <span className="block text-sm text-ink-2">
                          {r.holes} holes{r.price != null && `, ${formatPrice(r.price)}`}
                        </span>
                      </span>
                      <Icon name="sliders" className="h-5 w-5 text-ink-2" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        {mounted && rounds.length > 0 && (
          <p className="px-4 pt-2 text-sm text-ink-2">
            Kept on this device only. Courses don&apos;t tell GolfUtah what you booked or cancelled.
          </p>
        )}
      </div>
      {open && <RoundSheet key={open.id} round={open} today={now.date} onClose={() => setOpenId(null)} />}
    </Screen>
  );
}

function RoundSheet({
  round,
  today,
  onClose,
}: {
  round: Round;
  today: string;
  onClose: () => void;
}) {
  const row = "flex min-h-12 w-full items-center justify-between font-semibold text-link";
  return (
    <Sheet title={round.courseName} onClose={onClose}>
      <p className="text-ink-2">
        {formatDateLabel(round.date, today)}, {round.holes} holes
        {round.price != null && `, ${formatPrice(round.price)}`}
      </p>
      <button
        type="button"
        aria-pressed={round.booked}
        onClick={() => roundsStore.setBooked(round.id, !round.booked)}
        className={`mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg font-bold ${
          round.booked ? "bg-chip text-ink" : "bg-accent text-on-accent"
        }`}
      >
        {round.booked && <Icon name="check" />}
        {round.booked ? "Booked. Tap to undo" : "I booked this"}
      </button>
      <label className="mt-3 flex min-h-12 items-center justify-between gap-3 font-semibold">
        Tee time
        <input
          type="time"
          defaultValue={round.time}
          onBlur={(e) => e.target.value && roundsStore.setTime(round.id, e.target.value)}
          className="h-11 rounded-lg bg-page px-3 text-[max(1rem,16px)]"
        />
      </label>
      <ul className="mt-1 divide-y divide-line border-t border-line">
        <li>
          <button type="button" className={row} onClick={() => void saveToCalendar(round)}>
            Add to calendar <Icon name="share" />
          </button>
        </li>
        <li>
          <a className={row} href={mapsUrl(round.courseName, "")} target="_blank" rel="noopener noreferrer">
            Directions <Icon name="out" className="h-4 w-4" />
          </a>
        </li>
        <li>
          <a className={row} href={round.bookingUrl} target="_blank" rel="noopener noreferrer">
            Course booking page <Icon name="out" className="h-4 w-4" />
          </a>
        </li>
        <li>
          <Link className={row} href={`/course/${round.courseSlug}/`}>
            More times here <Icon name="flag" className="h-4 w-4" />
          </Link>
        </li>
        <li>
          <button
            type="button"
            className={`${row} !text-alert`}
            onClick={() => {
              roundsStore.remove(round.id);
              onClose();
            }}
          >
            Remove from my rounds <Icon name="close" className="h-4 w-4" />
          </button>
        </li>
      </ul>
    </Sheet>
  );
}
