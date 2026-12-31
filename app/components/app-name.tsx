import { APP_VERSION } from "@/lib/version";

/** The name, with the version beside it: how you tell an update arrived. */
export function AppName() {
  return (
    <div className="flex shrink-0 items-baseline gap-1.5">
      <h1 className="wide text-xl font-extrabold">Golf<span className="text-link">Utah</span></h1>
      <span className="narrow text-xs text-ink-2">{APP_VERSION}</span>
    </div>
  );
}
