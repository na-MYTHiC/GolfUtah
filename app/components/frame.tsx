import type { ReactNode } from "react";

/** Column every screen shares: phone-width, opening up on a computer. */
export const COLUMN = "mx-auto w-full max-w-[68rem]";

/**
 * The top of a screen. The strip behind the iPhone's clock
 * stays put; the title scrolls away under it; whatever is `pinned` stops
 * just below it.
 */
export function Screen({
  title,
  pinned,
  children,
}: {
  title: ReactNode;
  pinned?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <div className="sticky top-0 z-20 bg-page" style={{ height: "var(--safe-top)" }} />
      <header className="bg-page text-ink">
        <div className={COLUMN}>{title}</div>
      </header>
      <main className="flex-1" style={{ paddingBottom: "calc(5.5rem + var(--safe-bottom))" }}>
        {pinned && (
          <div className="sticky z-20" style={{ top: "var(--safe-top)" }}>
            {pinned}
          </div>
        )}
        {children}
      </main>
    </>
  );
}

/** Holds the room the day strip and filters will take. */
export function PinnedWaiting() {
  return (
    <>
      <div className="h-[4.75rem] bg-page" />
      <div className="h-[3.8rem] border-b border-line bg-sheet" />
    </>
  );
}

/** Shapes in place of a list that's on its way, and the daylight bar above it. */
export function Waiting() {
  return (
    <div role="status" aria-label="Loading tee times" className="flex flex-col gap-1.5">
      <div className="h-[8.75rem] bg-sheet px-4 pt-3 lg:mx-4 lg:mt-4 lg:rounded-xl">
        <div className="waiting">
          <div className="flex h-11 items-center">
            <div className="h-5 w-24 rounded bg-chip" />
          </div>
          <div className="mx-[1.375rem] h-14 rounded-lg bg-chip" />
        </div>
      </div>
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="bg-sheet px-4 py-4">
          <div className="waiting">
            <div className="h-5 w-1/2 rounded bg-chip" />
            <div className="mt-2 h-4 w-1/3 rounded bg-chip" />
            <div className="mt-3 flex gap-2">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-14 w-[5.5rem] shrink-0 rounded-lg bg-chip" />
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
