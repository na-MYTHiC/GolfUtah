"use client";

import { useSyncExternalStore } from "react";
import { DENSITIES, densityStore, type Density } from "@/lib/density";
import { APP_VERSION } from "@/lib/version";
import { Choices } from "./sheet";

/** The one setting there is, and the small print. */
export function Footer() {
  const size = useSyncExternalStore(
    densityStore.subscribe,
    densityStore.getSnapshot,
    densityStore.getServerSnapshot
  );
  return (
    <footer className="mt-8 flex flex-col gap-5 px-4 text-sm text-ink-2">
      <div className="text-ink">
        <Choices
          label="Text size"
          options={DENSITIES.map((d) => ({ value: d.id as Density, label: d.label }))}
          value={size}
          onChange={(d) => densityStore.set(d)}
        />
      </div>
      <p className="max-w-prose">
        Tee times come from each course&apos;s own booking system and are checked about every ten
        minutes. The course&apos;s booking page has the final word. Distances are straight-line.
        Weather is from Open-Meteo.
      </p>
      <p>GolfUtah {APP_VERSION}</p>
    </footer>
  );
}
