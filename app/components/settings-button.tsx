"use client";

import { useState, useSyncExternalStore } from "react";
import { DENSITIES, densityStore, type Density } from "@/lib/density";
import { APP_VERSION } from "@/lib/version";
import { Choices, Sheet } from "./sheet";

/**
 * Text size and the small print, behind one button in the corner. It's
 * set once and forgotten, so it gets no room on the page itself.
 */
export function SettingsButton() {
  const [open, setOpen] = useState(false);
  const size = useSyncExternalStore(
    densityStore.subscribe,
    densityStore.getSnapshot,
    densityStore.getServerSnapshot
  );
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Text size and about"
        className="-mr-2 flex h-12 w-12 shrink-0 items-center justify-center text-lg font-bold text-on-night"
      >
        <span aria-hidden>
          A<span className="text-sm">a</span>
        </span>
      </button>
      {open && (
        <Sheet title="Text size" onClose={() => setOpen(false)}>
          <Choices
            label="Text size"
            hideLabel
            options={DENSITIES.map((d) => ({ value: d.id as Density, label: d.label }))}
            value={size}
            onChange={(d) => densityStore.set(d)}
          />
          <h3 className="mt-6 font-semibold">About GolfUtah</h3>
          <p className="mt-1 text-sm text-ink-2">
            Tee times come from each course&apos;s own booking system and are checked about every
            ten minutes. The course&apos;s booking page has the final word. Distances are
            straight-line. Weather is from Open-Meteo.
          </p>
          <p className="mt-3 text-sm text-ink-2">Version {APP_VERSION.slice(1)}</p>
        </Sheet>
      )}
    </>
  );
}
