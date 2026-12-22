import type { ReactNode } from "react";

/** Column every screen shares: phone-width, opening up on a computer. */
export const COLUMN = "mx-auto w-full max-w-[68rem]";

/**
 * The night-blue top of a screen. The strip behind the iPhone's clock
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
      <div className="sticky top-0 z-20 bg-night" style={{ height: "var(--safe-top)" }} />
      <header className="on-night bg-night text-on-night">
        <div className={COLUMN}>{title}</div>
      </header>
      {pinned && (
        <div className="sticky z-20" style={{ top: "var(--safe-top)" }}>
          {pinned}
        </div>
      )}
      <main className="flex-1" style={{ paddingBottom: "calc(5.5rem + var(--safe-bottom))" }}>
        {children}
      </main>
    </>
  );
}

/** Shapes in place of a list that's on its way. */
export function Waiting({ rows = 4 }: { rows?: number }) {
  return (
    <div role="status" aria-label="Loading tee times" className="flex flex-col gap-1.5">
      {Array.from({ length: rows }, (_, i) => (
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
