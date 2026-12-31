import { Suspense } from "react";
import { AppName } from "./components/app-name";
import { PinnedWaiting, Screen, Waiting } from "./components/frame";
import { TeeTimes } from "./components/tee-times";

/** What's drawn before any JavaScript: the same frame, minus the times. */
function Opening() {
  return (
    <Screen
      title={
        <div className="flex h-12 items-center px-4">
          <AppName />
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
