import { Suspense } from "react";
import { PinnedWaiting, Screen, Waiting } from "./components/frame";
import { TeeTimes } from "./components/tee-times";

/** What's drawn before any JavaScript: the same frame, minus the times. */
function Opening() {
  return (
    <Screen
      title={
        <div className="flex h-12 items-center px-4">
          <h1 className="wide text-xl font-extrabold">Golf<span className="text-link">Utah</span></h1>
        </div>
      }
      pinned={<PinnedWaiting />}
    >
      <Waiting />
    </Screen>
  );
}

export default function Home() {
  return (
    <Suspense fallback={<Opening />}>
      <TeeTimes />
    </Suspense>
  );
}
