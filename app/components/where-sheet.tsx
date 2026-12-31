"use client";

import { useState } from "react";
import type { Filters } from "@/lib/filters";
import type { Origin } from "@/lib/search";
import type { useLocation } from "@/lib/location";
import { REGIONS, findRegion } from "@/lib/regions";
import { CITIES, COUNTIES } from "@/lib/utah-places";
import { Icon } from "./icons";
import { Choices, Sheet } from "./sheet";

const RADII = [
  { value: 0, label: "Any distance" },
  { value: 15, label: "15 mi" },
  { value: 30, label: "30 mi" },
  { value: 60, label: "60 mi" },
  { value: 100, label: "100 mi" },
] as const;

/** What the Where button says. */
export function whereLabel(f: Filters, origin: Origin | null): string {
  // Only from links shared before v100, which had a search box.
  if (f.q) return `“${f.q}”`;
  if (f.county) return `${f.county} County`;
  const region = findRegion(f.region);
  if (region) return region.name;
  if (f.near && origin?.city) return origin.city;
  if (f.radius && origin) return `Within ${f.radius} mi`;
  return "All of Utah";
}

/** Clears every way of choosing a place, so two can't quietly combine. */
const ANYWHERE = { near: "", radius: null, region: "", county: "", q: "" };

export function WhereSheet({
  filters,
  set,
  origin,
  location,
  matching,
  onClose,
}: {
  filters: Filters;
  set: (change: Partial<Filters>) => void;
  origin: Origin | null;
  location: ReturnType<typeof useLocation>;
  matching: string;
  onClose: () => void;
}) {
  const [typed, setTyped] = useState("");
  const needle = typed.trim().toLowerCase();
  const starts = (name: string) => name.toLowerCase().startsWith(needle);
  const places = needle
    ? [
        ...CITIES.filter((c) => starts(c.name)).map((c) => ({ city: c.name, note: `${c.county} County` })),
        ...COUNTIES.filter(starts).map((c) => ({ county: c as string, note: "whole county" })),
      ].slice(0, 6)
    : [];

  const useDevice = async () => {
    if ((await location.locate()) || location.coords) {
      set({ ...ANYWHERE, radius: filters.radius ?? 30 });
    }
  };

  const usingDevice = origin != null && !origin.city;
  const row =
    "flex min-h-12 w-full items-center justify-between gap-3 rounded-lg px-3 text-left font-medium";

  return (
    <Sheet
      title="Where"
      onClose={onClose}
      footer={
        <button
          type="button"
          onClick={onClose}
          className="min-h-12 w-full rounded-lg bg-accent font-bold text-on-accent"
        >
          {matching}
        </button>
      }
    >
      {!usingDevice && (
        <button
          type="button"
          onClick={useDevice}
          disabled={location.state === "asking"}
          className="flex min-h-12 w-full items-center gap-2 rounded-lg bg-chip px-3 font-semibold active:bg-chip-2"
        >
          <Icon name="pin" />
          {location.state === "asking" ? "Finding you…" : "Near me"}
        </button>
      )}
      {location.state === "failed" && (
        <p role="alert" className="mt-2 text-sm text-alert">
          Your phone didn&apos;t share its location. Allow it for this site in your browser&apos;s
          settings, or type a city below.
        </p>
      )}

      <label className="mt-3 block">
        <span className="sr-only">City or county</span>
        <span className="relative block">
          <Icon name="search" className="absolute left-3 top-3.5 h-5 w-5 text-ink-2" />
          {/* 16px at least, or iPhones zoom the page when it's tapped. */}
          <input
            type="search"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="City or county"
            autoComplete="off"
            className="h-12 w-full rounded-lg bg-page pl-10 pr-3 text-[max(1rem,16px)] text-ink placeholder:text-ink-2"
          />
        </span>
      </label>
      {needle && (
        <ul className="mt-1">
          {places.map((p) => (
            <li key={"city" in p ? p.city : `county ${p.county}`}>
              <button
                type="button"
                onClick={() => {
                  set(
                    "city" in p
                      ? { ...ANYWHERE, near: p.city, radius: filters.radius ?? 30 }
                      : { ...ANYWHERE, county: p.county }
                  );
                  setTyped("");
                }}
                className={`${row} active:bg-chip`}
              >
                {"city" in p ? p.city : `${p.county} County`}
                <span className="text-sm font-normal text-ink-2">{p.note}</span>
              </button>
            </li>
          ))}
          {places.length === 0 && (
            <li className="px-3 py-3 text-sm text-ink-2">
              No Utah city or county starts with “{typed.trim()}”.
            </li>
          )}
        </ul>
      )}

      {origin && (
        <div className="mt-5">
          <Choices
            label={origin.city ? `Distance from ${origin.city}` : "Distance from you"}
            options={RADII}
            value={(filters.radius ?? 0) as (typeof RADII)[number]["value"]}
            onChange={(r) => set({ radius: r || null, region: "", county: "" })}
          />
          {!origin.city && (
            <button
              type="button"
              disabled={location.state === "asking"}
              onClick={() => void location.locate()}
              className="mr-6 mt-1 min-h-11 text-sm font-medium text-link"
            >
              {location.state === "asking" ? "Finding you…" : "Update my location"}
            </button>
          )}
          <button
            type="button"
            onClick={() => (origin.city ? set(ANYWHERE) : (location.forget(), set({ radius: null })))}
            className="mt-1 min-h-11 text-sm font-medium text-link"
          >
            {origin.city ? `Stop measuring from ${origin.city}` : "Forget my location"}
          </button>
        </div>
      )}

      <fieldset className="mt-4">
        <legend className="mb-1 font-semibold">Or a part of Utah</legend>
        {[{ id: "", name: "All of Utah" }, ...REGIONS].map((r) => {
          const on = r.id
            ? filters.region === r.id
            : !filters.region && !filters.county && !filters.radius && !filters.q;
          return (
            <button
              key={r.id}
              type="button"
              aria-pressed={on}
              // "All of Utah" also stops measuring from a city: the button would go
              // on naming the city otherwise.
              onClick={() => set(r.id ? { region: r.id, county: "", radius: null, q: "" } : ANYWHERE)}
              className={`${row} ${on ? "bg-accent text-on-accent" : "active:bg-chip"}`}
            >
              {r.name}
              {on && <Icon name="check" />}
            </button>
          );
        })}
      </fieldset>
    </Sheet>
  );
}
