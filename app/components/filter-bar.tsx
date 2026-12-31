"use client";

import { useState } from "react";
import type { Filters } from "@/lib/filters";
import type { Origin } from "@/lib/search";
import type { useLocation } from "@/lib/location";
import { Icon } from "./icons";
import { Choices, Sheet } from "./sheet";
import { WhereSheet, whereLabel } from "./where-sheet";

const HOLES = [
  { value: 0, label: "Either" },
  { value: 9, label: "9 holes" },
  { value: 18, label: "18 holes" },
] as const;

const PRICES = [
  { value: 0, label: "Any price" },
  { value: 25, label: "$25" },
  { value: 40, label: "$40" },
  { value: 60, label: "$60" },
  { value: 80, label: "$80" },
  { value: 120, label: "$120" },
] as const;

const SORTS = [
  { value: "nearest", label: "Nearest" },
  { value: "price", label: "Lowest price per hole" },
] as const;

const LIGHT = [
  { value: "any", label: "Any time" },
  { value: "light", label: "Finish before dark" },
] as const;

const control = "flex h-11 items-center gap-1.5 rounded-lg px-3 text-[0.9375rem] font-semibold";

/**
 * Group size and place, always in reach, with everything else one tap
 * away. A filter that's on looks on, and reads as what it does.
 */
export function FilterBar({
  filters,
  set,
  matching,
  where,
}: {
  filters: Filters;
  set: (change: Partial<Filters>) => void;
  /** "Show 11 courses", for the button that closes a sheet. */
  matching: string;
  /** Left out on a course's own page, which is only in one place. */
  where?: { origin: Origin | null; location: ReturnType<typeof useLocation> };
}) {
  const [open, setOpen] = useState<"where" | "more" | null>(null);
  const close = () => setOpen(null);
  const extras = [
    filters.holes && `${filters.holes} holes`,
    filters.maxPrice && `Under $${filters.maxPrice}`,
    filters.light && "Before dark",
    where && filters.starred && "Starred",
  ].filter(Boolean) as string[];
  const placed = Boolean(filters.region || filters.county || filters.radius || filters.near || filters.q);

  return (
    // Wraps when the place would be squeezed: small phones, large text. The
    // lopsided growth gives a shared row's spare width to the place, while
    // the group size fills a row of its own.
    <div className="flex flex-wrap items-center gap-2 px-4 py-2">
      <div role="group" aria-label="Players" className="flex shrink-0 grow items-center rounded-lg bg-chip pl-2">
        <Icon name="people" className="mr-0.5 h-4 w-4 text-ink-2" />
        {[1, 2, 3, 4].map((n) => {
          const on = n === filters.players;
          return (
            <button
              key={n}
              type="button"
              aria-pressed={on}
              aria-label={n === 1 ? "1 player" : `${n} players`}
              onClick={() => set({ players: n })}
              className={`flex h-11 min-w-9 flex-1 items-center justify-center rounded-lg font-semibold ${
                !on ? "text-ink-2" : n > 1 ? "bg-accent text-on-accent" : "bg-chip-2 text-ink"
              }`}
            >
              {n}
            </button>
          );
        })}
      </div>

      <div className={`flex flex-[999_1_0%] gap-2 ${where ? "min-w-[10.75rem]" : ""}`}>
      {where && (
        <button
          type="button"
          onClick={() => setOpen("where")}
          className={`${control} min-w-0 flex-1 ${placed ? "bg-accent text-on-accent" : "bg-chip"}`}
        >
          {!placed && <Icon name="pin" className="h-4 w-4" />}
          <span className="narrow truncate">{whereLabel(filters, where.origin)}</span>
        </button>
      )}

      <button
        type="button"
        onClick={() => setOpen("more")}
        className={`${control} ${where ? "max-w-[6.5rem]" : ""} shrink-0 ${
          extras.length ? "bg-accent text-on-accent" : "bg-chip"
        }`}
      >
        <span className="narrow truncate">
          {extras.length === 0 ? "Filters" : extras.length === 1 ? extras[0] : `${extras.length} filters`}
        </span>
      </button>

      </div>

      {open === "where" && where && (
        <WhereSheet {...where} filters={filters} set={set} matching={matching} onClose={close} />
      )}
      {open === "more" && (
        <Sheet
          title="Filters"
          onClose={close}
          footer={
            <div className="flex gap-2">
              {extras.length > 0 && (
                <button
                  type="button"
                  onClick={() => set({ holes: null, maxPrice: null, light: false, ...(where && { starred: false }) })}
                  className="min-h-12 rounded-lg bg-chip px-5 font-semibold"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={close}
                className="min-h-12 flex-1 rounded-lg bg-accent font-bold text-on-accent"
              >
                {matching}
              </button>
            </div>
          }
        >
          <div className="flex flex-col gap-6">
            <Choices
              label="Holes"
              options={HOLES}
              value={(filters.holes ?? 0) as 0 | 9 | 18}
              onChange={(v) => set({ holes: v || null })}
            />
            <Choices
              label="Green fee up to"
              options={PRICES}
              value={(filters.maxPrice ?? 0) as 0}
              onChange={(v) => set({ maxPrice: v || null })}
            />
            <Choices
              label="Daylight"
              options={LIGHT}
              value={filters.light ? "light" : "any"}
              onChange={(v) => set({ light: v === "light" })}
            />
            {where && (
              <>
                <Choices
                  label="Order"
                  options={SORTS}
                  value={filters.sort}
                  onChange={(sort) => set({ sort })}
                />
                <Choices
                  label="Courses"
                  options={[
                    { value: "all", label: "All" },
                    { value: "starred", label: "Starred only" },
                  ]}
                  value={filters.starred ? "starred" : "all"}
                  onChange={(v) => set({ starred: v === "starred" })}
                />
                {filters.sort === "nearest" && !where.origin && (
                  <p className="-mt-3 text-sm text-ink-2">
                    Courses are in name order until you choose “Near me” or a city under Where.
                  </p>
                )}
              </>
            )}
          </div>
        </Sheet>
      )}
    </div>
  );
}
