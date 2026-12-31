"use client";

/** A screen that broke. The tabs below it still work. */
export default function ScreenError() {
  return (
    <main
      role="alert"
      className="flex-1 px-4 text-center"
      style={{ paddingTop: "calc(6rem + var(--safe-top))" }}
    >
      <h1 className="wide text-lg font-bold">Something went wrong</h1>
      <p className="mt-1 text-ink-2">Your starred courses and rounds are still saved.</p>
      <button
        type="button"
        onClick={() => location.reload()}
        className="mt-4 min-h-11 rounded-lg bg-accent px-4 font-bold text-on-accent"
      >
        Reload
      </button>
    </main>
  );
}
