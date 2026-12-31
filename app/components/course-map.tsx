"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { CourseResult } from "@/lib/search";
import type { Coords } from "@/lib/location";
import { formatPrice, plural } from "@/lib/format";
import { COUNTY_LINES, LAKES, MAP_HEIGHT, MAP_WIDTH, STATE, project } from "@/lib/utah-map";
import { CITIES } from "@/lib/utah-places";

/** What's in the middle, and how many screen pixels one map unit takes. */
interface View {
  x: number;
  y: number;
  k: number;
}
interface Spot {
  x: number;
  y: number;
}
interface Pin extends Spot {
  members: { result: CourseResult; at: Spot }[];
}

/** Closer than this there's nothing more to see: the map has no streets. */
const CLOSEST = 24;
/** How far a finger can wander and still be a tap. */
const SLOP = 8;

/** Named first, so the state reads at a glance; the rest as there's room. */
const MAIN = ["Salt Lake City", "St. George", "Moab", "Logan", "Provo", "Ogden", "Vernal", "Cedar City", "Price", "Richfield", "Park City"];
const rank = (name: string) => (MAIN.includes(name) ? MAIN.indexOf(name) : MAIN.length);
const PLACES = [...CITIES]
  .sort((a, b) => rank(a.name) - rank(b.name))
  .map((c) => ({ name: c.name, main: rank(c.name) < MAIN.length, ...project(c.lat, c.lon) }));

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

/**
 * The courses that fit the search, where they are. Pins are prices, like
 * every other map of things to book; courses too close to tell apart share
 * one, which opens as you zoom in.
 */
export function CourseMap({
  results,
  me,
  list,
}: {
  results: CourseResult[];
  /** The phone's own position, when it's been shared. */
  me: Coords | null;
  /** Draws the tapped courses, as the list would. */
  list: (results: CourseResult[]) => ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number; rem: number } | null>(null);
  /** Null until it's moved: the view that fits every course. */
  const [moved, setMoved] = useState<View | null>(null);
  const [chosen, setChosen] = useState<readonly string[]>([]);

  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () =>
      setSize({
        w: el.clientWidth,
        h: el.clientHeight,
        rem: parseFloat(getComputedStyle(document.documentElement).fontSize),
      });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const spots = useMemo(
    () => results.map((result) => ({ result, at: project(result.course.lat, result.course.lon) })),
    [results]
  );

  const fit = (points: Spot[]): View => {
    const { w, h, rem } = size!;
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    return {
      x: (left + right) / 2,
      y: (top + bottom) / 2,
      k: Math.min(
        (w - 6 * rem) / Math.max(1, right - left),
        (h - 7.5 * rem) / Math.max(1, bottom - top),
        CLOSEST / 2
      ),
    };
  };
  const whole = size ? Math.min(size.w / MAP_WIDTH, size.h / MAP_HEIGHT) : 1;
  /**
   * Keeps Utah on screen: it stops a little past its edges, or sits in the
   * middle when it all fits. Further past the bottom, where the card goes.
   */
  const tidy = (v: View): View => {
    const { w, h, rem } = size!;
    const k = clamp(v.k, whole * 0.9, CLOSEST);
    const along = (at: number, length: number, half: number, before: number, after: number) =>
      clamp(at, Math.min(half - before, length / 2), Math.max(length - half + after, length / 2));
    return {
      x: along(v.x, MAP_WIDTH, w / 2 / k, (4 * rem) / k, (4 * rem) / k),
      y: along(v.y, MAP_HEIGHT, h / 2 / k, (4 * rem) / k, (0.6 * h) / k),
      k,
    };
  };
  const view = size ? (moved ?? tidy(fit(spots.map((s) => s.at)))) : null;

  /** Zooms so that whatever is under (px, py) stays under it. */
  const zoom = (v: View, by: number, px: number, py: number): View => {
    const k = clamp(v.k * by, whole * 0.9, CLOSEST);
    const dx = px - size!.w / 2;
    const dy = py - size!.h / 2;
    return tidy({ x: v.x + dx / v.k - dx / k, y: v.y + dy / v.k - dy / k, k });
  };

  // Handlers read the view as it is now: several moves can land in one frame.
  const live = useRef(view);
  useLayoutEffect(() => {
    live.current = view;
  });
  const go = (next: View) => {
    live.current = next;
    setMoved(next);
  };
  const step = (by: number) => size && live.current && go(zoom(live.current, by, size.w / 2, size.h / 2));

  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const dragged = useRef(false);
  const start = useRef({ x: 0, y: 0 });
  const place = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const down = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (fingers.current.size === 0) {
      dragged.current = false;
      start.current = place(e);
    }
    fingers.current.set(e.pointerId, place(e));
  };
  const move = (e: PointerEvent) => {
    const was = fingers.current.get(e.pointerId);
    if (!was || !live.current) return;
    const is = place(e);
    if (!dragged.current) {
      if (fingers.current.size < 2 && Math.hypot(is.x - start.current.x, is.y - start.current.y) < SLOP) return;
      dragged.current = true;
    }
    // Only once it's a drag: capturing at once would take the tap from the pin.
    if (!box.current!.hasPointerCapture(e.pointerId)) box.current!.setPointerCapture(e.pointerId);
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
    fingers.current.set(e.pointerId, is);
    const v = live.current;
    if (!other) {
      go(tidy({ ...v, x: v.x - (is.x - was.x) / v.k, y: v.y - (is.y - was.y) / v.k }));
      return;
    }
    const before = Math.hypot(was.x - other.x, was.y - other.y);
    const after = Math.hypot(is.x - other.x, is.y - other.y);
    // The middle of the pinch moves too, and carries the map with it.
    const slid = { ...v, x: v.x - (is.x - was.x) / 2 / v.k, y: v.y - (is.y - was.y) / 2 / v.k };
    go(zoom(slid, after / Math.max(1, before), (is.x + other.x) / 2, (is.y + other.y) / 2));
  };
  const up = (e: PointerEvent) => fingers.current.delete(e.pointerId);

  // A trackpad pinch arrives as a wheel with Ctrl held. A plain wheel is
  // left to scroll the page. Not React's onWheel, which can't stop the
  // browser zooming the whole page instead.
  const onWheel = useRef<(e: WheelEvent) => void>(() => {});
  useLayoutEffect(() => {
    onWheel.current = (e) => {
      if (!(e.ctrlKey || e.metaKey) || !live.current) return;
      e.preventDefault();
      const p = place(e);
      go(zoom(live.current, Math.exp(-e.deltaY / 200), p.x, p.y));
    };
  });
  useEffect(() => {
    const el = box.current!;
    const wheel = (e: WheelEvent) => onWheel.current(e);
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  const onScreen = (p: Spot): Spot => ({
    x: (p.x - view!.x) * view!.k + size!.w / 2,
    y: (p.y - view!.y) * view!.k + size!.h / 2,
  });
  const near = (p: Spot, margin: number) =>
    p.x > -margin && p.y > -margin && p.x < size!.w + margin && p.y < size!.h + margin;

  const pins: Pin[] = [];
  const names: (Spot & { name: string })[] = [];
  if (view && size) {
    const { rem } = size;
    // In the list's order, so a starred course keeps its own pin's place.
    for (const s of spots) {
      const p = onScreen(s.at);
      const close = pins.find((o) => Math.abs(o.x - p.x) < 3.9 * rem && Math.abs(o.y - p.y) < 2.3 * rem);
      if (close) close.members.push(s);
      else pins.push({ ...p, members: [s] });
    }
    for (const c of PLACES) {
      if (!c.main && view.k < 4) continue;
      const p = onScreen(c);
      // Below its dot, out of the way of a pin on the same town.
      const taken =
        !near(p, 0) ||
        pins.some((o) => Math.abs(o.x - p.x) < 4.6 * rem && Math.abs(o.y - p.y - 0.6 * rem) < 1.7 * rem) ||
        names.some((o) => Math.abs(o.x - p.x) < 6.5 * rem && Math.abs(o.y - p.y) < 1.3 * rem);
      if (!taken) names.push({ ...p, name: c.name });
    }
  }

  const tap = ({ members, y }: Pin) => {
    if (dragged.current || !live.current) return;
    // Open a shared pin by going closer. As close as it gets, list them.
    if (members.length > 1 && live.current.k < CLOSEST * 0.95) {
      const closer = fit(members.map((m) => m.at));
      setChosen([]);
      go(tidy({ ...closer, k: Math.max(closer.k, live.current.k * 1.8) }));
      return;
    }
    setChosen(members.map((m) => m.result.course.slug));
    // Out from under the card about to open.
    if (y > size!.h * 0.4) {
      const v = live.current;
      go(tidy({ ...v, y: v.y + (y - size!.h * 0.3) / v.k }));
    }
  };

  const shown = results.filter((r) => chosen.includes(r.course.slug));
  const button = "flex h-11 w-11 items-center justify-center text-xl font-bold active:bg-chip-2";

  return (
    <div
      ref={box}
      role="group"
      aria-label="Map of courses"
      // Down to the tabs on a phone, whatever is above it.
      className="relative h-[max(22rem,calc(100dvh-27.5rem-var(--safe-top)-var(--safe-bottom)))] touch-none select-none overflow-hidden border-y border-line bg-page lg:mx-4 lg:h-[max(24rem,calc(100dvh-29rem))] lg:rounded-xl lg:border-x"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onClick={() => !dragged.current && setChosen([])}
      onDoubleClick={(e) => {
        if (!live.current || (e.target as Element).closest("button, a")) return;
        const p = place(e);
        go(zoom(live.current, 2, p.x, p.y));
      }}
    >
      {view && size && (
        <>
          <svg aria-hidden className="absolute inset-0 h-full w-full">
            <g transform={`translate(${size.w / 2 - view.x * view.k} ${size.h / 2 - view.y * view.k}) scale(${view.k})`}>
              <path d={STATE} fill="var(--sheet)" stroke="var(--chip-2)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
              <path d={LAKES} fill="var(--page)" stroke="var(--line)" vectorEffect="non-scaling-stroke" />
              <path d={COUNTY_LINES} fill="none" stroke="var(--line)" vectorEffect="non-scaling-stroke" />
            </g>
          </svg>

          {names.map((n) => (
            <span
              key={n.name}
              aria-hidden
              className="narrow pointer-events-none absolute flex -translate-x-1/2 flex-col items-center whitespace-nowrap text-xs text-ink-2"
              style={{ left: n.x, top: n.y }}
            >
              <span className="h-1 w-1 rounded-full bg-ink-2" />
              {n.name}
            </span>
          ))}

          {me && (
            <span
              role="img"
              aria-label="You are here"
              className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[0.2rem] border-page bg-ink"
              style={{ left: onScreen(project(me.lat, me.lon)).x, top: onScreen(project(me.lat, me.lon)).y }}
            />
          )}

          {pins.filter((p) => near(p, 40)).map((pin) => {
            const { course, times } = pin.members[0].result;
            const several = pin.members.length > 1;
            const low = Math.min(...times.map((t) => t.low ?? Infinity));
            const on = pin.members.some((m) => chosen.includes(m.result.course.slug));
            return (
              <button
                key={course.slug}
                type="button"
                aria-pressed={several ? undefined : on}
                aria-label={
                  several
                    ? `${pin.members.length} courses around ${course.city}`
                    : `${course.name}, ${plural(times.length, "time")}, ${
                        low === Infinity ? "no price listed" : `from ${formatPrice(low)}`
                      }`
                }
                onClick={(e) => {
                  e.stopPropagation();
                  tap(pin);
                }}
                className={`absolute flex h-11 min-w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center ${on ? "z-10" : ""}`}
                style={{ left: pin.x, top: pin.y }}
              >
                <span
                  className={`narrow flex h-7 items-center whitespace-nowrap rounded-full px-2 text-sm font-bold ring-2 ${
                    on
                      ? "bg-ink text-page ring-ink"
                      : several
                        ? "bg-chip-2 text-ink ring-page"
                        : "bg-accent text-on-accent ring-page"
                  }`}
                >
                  {several
                    ? `${pin.members.length} courses`
                    : low === Infinity
                      ? "No price"
                      : formatPrice(low)}
                </span>
              </button>
            );
          })}

          <div
            className="absolute right-3 top-3 flex flex-col divide-y divide-line overflow-hidden rounded-lg bg-chip"
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" aria-label="Zoom in" className={button} onClick={() => step(2)}>
              +
            </button>
            <button type="button" aria-label="Zoom out" className={button} onClick={() => step(0.5)}>
              −
            </button>
          </div>
          {moved && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMoved(null);
              }}
              className="absolute left-3 top-3 h-11 rounded-lg bg-chip px-3 text-sm font-semibold active:bg-chip-2"
            >
              Show all
            </button>
          )}

          {shown.length > 0 && (
            <div
              // Its own scrolling and swiping, not the map's.
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
              className="absolute inset-x-2 bottom-2 z-20 max-h-[60%] touch-auto overflow-y-auto overscroll-contain rounded-xl bg-line ring-1 ring-line lg:right-auto lg:w-[34rem] lg:[&>ul]:grid-cols-1 lg:[&>ul]:px-0"
            >
              {list(shown)}
            </div>
          )}
        </>
      )}
    </div>
  );
}
