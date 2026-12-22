import { Suspense } from "react";
import { Screen, Waiting } from "./components/frame";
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
      pinned={
        <>
          <div className="h-[4.75rem] bg-night" />
          <div className="h-[3.8rem] border-b border-line bg-sheet" />
        </>
      }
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
