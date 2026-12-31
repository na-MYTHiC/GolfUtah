import type { Metadata } from "next";
import Link from "next/link";
import { COLUMN, Screen } from "./components/frame";

export const metadata: Metadata = { title: "Page not found, GolfUtah" };

export default function NotFound() {
  return (
    <Screen
      title={
        <div className="flex h-12 items-center px-4">
          <p className="wide text-xl font-extrabold">Golf<span className="text-link">Utah</span></p>
        </div>
      }
    >
      <div className={`${COLUMN} px-4 py-12 text-center`}>
        <h1 className="wide text-lg font-bold">There&apos;s no page here</h1>
        <p className="mt-1 text-ink-2">The link may be old, or missing a piece.</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Link
            href="/"
            className="flex min-h-11 items-center rounded-lg bg-accent px-4 font-bold text-on-accent"
          >
            Find a tee time
          </Link>
          <Link href="/courses/" className="flex min-h-11 items-center rounded-lg bg-chip px-4 font-semibold">
            All courses
          </Link>
        </div>
      </div>
    </Screen>
  );
}
