"use client";

import { formatPrice, formatTime, plural } from "@/lib/format";
import type { TeeTime } from "@/lib/search";
import { Icon } from "./icons";

/** "$18", "$18–36" when 9 and 18 cost differently. */
export function priceRange(t: Pick<TeeTime, "low" | "high">): string {
  if (t.low == null) return "No price";
  return t.high !== t.low ? `${formatPrice(t.low)}–${formatPrice(t.high).slice(1)}` : formatPrice(t.low);
}

/** Open places in the group, drawn as the four a tee sheet has. */
export function Places({ open }: { open: number }) {
  return (
    <span aria-hidden className="flex gap-[0.2rem]">
      {[1, 2, 3, 4].map((n) => (
        <span
          key={n}
          className={`h-1.5 w-1.5 rounded-full ${
            n <= open ? "bg-current" : "ring-1 ring-inset ring-current opacity-50"
          }`}
        />
      ))}
    </span>
  );
}

export function TimeChip({
  time,
  dark = false,
  fresh = false,
  onPick,
}: {
  time: TeeTime;
  /** Tees off before sunrise or after sunset. */
  dark?: boolean;
  /** Appeared since the last look. */
  fresh?: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      aria-label={
        `${formatTime(time.time)}, ${time.low == null ? "no price listed" : priceRange(time)}, ` +
        `${plural(time.spots, "place")} open${dark ? ", in the dark" : ""}${fresh ? ", just opened" : ""}`
      }
      className="narrow relative flex h-14 min-w-[5.5rem] shrink-0 flex-col justify-center rounded-lg bg-chip px-2.5 text-left leading-tight text-ink active:bg-chip-2"
    >
      <span className="flex items-center justify-between gap-1 whitespace-nowrap text-[1.0625rem] font-bold">
        {formatTime(time.time)}
        {dark && <Icon name="moon" className="h-3.5 w-3.5 text-ink-2" />}
      </span>
      <span className="mt-0.5 flex items-center justify-between gap-2 whitespace-nowrap text-[0.8125rem] text-ink-2">
        {priceRange(time)}
        <Places open={time.spots} />
      </span>
      {fresh && (
        <span className="absolute -right-0.5 -top-1.5 rounded bg-accent px-1 text-xs font-bold text-on-accent">
          New
        </span>
      )}
    </button>
  );
}
