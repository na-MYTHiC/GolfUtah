"use client";

import type { StaticCourse, StaticSlot } from "@/lib/static-data";
import type { TeeTime } from "@/lib/search";
import { daylight, describeWeather, weatherAt, windLevel, type DayWeather } from "@/lib/weather";
import { formatDateLabel, formatLongDate, formatPrice, formatTime, plural, todayInUtah } from "@/lib/format";
import { sunTimes } from "@/lib/sun";
import { askAbout, roundId, roundsStore } from "@/lib/rounds";
import { withPlayers } from "@/lib/booking";
import { CALL_FIRST, needsCall } from "@/lib/unconfirmed";
import { Icon } from "./icons";
import { Sheet } from "./sheet";

export interface Picked {
  course: StaticCourse;
  date: string;
  time: TeeTime;
}

/**
 * One tee time, and what it takes to decide on it: the price with the
 * cart spelled out, whether you'd finish in daylight, and the weather at
 * that hour. The button leaves for the course's own booking page.
 */
export function SlotSheet({
  picked: { course, date, time },
  players,
  weather,
  onClose,
}: {
  picked: Picked;
  players: number;
  weather: DayWeather | null;
  onClose: () => void;
}) {
  const hour = weatherAt(weather, time.time);
  const sunset = weather?.sunset ?? sunTimes(date, course.lat, course.lon).sunset;

  const early = time.time < (weather?.sunrise ?? sunTimes(date, course.lat, course.lon).sunrise);

  const book = (slot: StaticSlot) => {
    const id = roundId(course.slug, date, slot.time, slot.holes);
    roundsStore.remember({
      id,
      courseSlug: course.slug,
      courseName: course.name,
      date,
      time: slot.time,
      holes: slot.holes,
      price: slot.price,
      bookingUrl: slot.url,
    });
    askAbout(id);
    // Out of the way for "Did you book it?" on return. Not at once: taking
    // the link off the page mid-tap can cancel it.
    setTimeout(onClose, 700);
  };

  return (
    <Sheet title={`${formatDateLabel(date, todayInUtah())} at ${formatTime(time.time)}`} onClose={onClose}>
      <p className="text-ink-2">
        {course.name}, {course.city}
      </p>
      {hour && (
        <p className="mt-1 text-ink-2">
          {describeWeather(hour.weatherCode).label}, {hour.temperatureF}° and{" "}
          <span className={windLevel(hour.windMph) === "windy" ? "font-semibold text-alert" : ""}>
            {hour.windMph} mph wind
          </span>
          {hour.precipChance >= 20 && `, ${hour.precipChance}% chance of rain or snow`}
        </p>
      )}

      {early && (
        <p className="mt-1 flex items-center gap-1.5 font-medium text-alert">
          <Icon name="moon" className="h-4 w-4" />
          This is before sunrise.
        </p>
      )}

      {needsCall(course.slug) && <p className="mt-1 font-medium text-alert">{CALL_FIRST}</p>}

      <ul className="mt-4 flex flex-col gap-3">
        {time.options.map((slot, i) => {
          const light = daylight(sunset, slot.time, slot.holes);
          // "Front" is only news on a nine; on an eighteen it's the norm.
          const side =
            slot.side === "Back" || (slot.side === "Front" && slot.holes === 9)
              ? `, ${slot.side.toLowerCase()} nine first`
              : "";
          return (
            <li key={i} className="rounded-xl bg-page p-4">
              <div className="flex items-baseline justify-between gap-3">
                <p className="wide text-lg font-bold">
                  {slot.holes} holes
                  <span className="text-sm font-normal text-ink-2">
                    {slot.holes === 9 ? side.replace(" first", "") : side}
                  </span>
                </p>
                <p className="text-xl font-bold">
                  {slot.price == null ? (
                    <span className="text-base font-medium text-ink-2">No price listed</span>
                  ) : (
                    formatPrice(slot.price)
                  )}
                </p>
              </div>
              <div className="mt-1 flex justify-between gap-3 text-sm text-ink-2">
                <p>{plural(slot.spots, "place")} open</p>
                <p className="text-right">
                  {slot.withCart
                    ? "Cart included"
                    : slot.cart != null
                      ? `Cart is ${formatPrice(slot.cart)} more per rider`
                      : slot.price != null && "Cart price not listed"}
                </p>
              </div>
              {slot.rate && !/^public/i.test(slot.rate) && (
                <p className="mt-1 text-sm text-ink-2">
                  Rate: {slot.rate}
                  {/resident/i.test(slot.rate) && ". Check you qualify."}
                </p>
              )}
              {light?.short && (
                <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-alert">
                  <Icon name="moon" className="h-4 w-4" />
                  Likely done about {formatTime(light.finishesAt)}. Sunset is {formatTime(sunset)}.
                </p>
              )}
              <a
                href={withPlayers(slot.url, players)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => book(slot)}
                className="mt-3 flex min-h-12 items-center justify-center gap-1.5 rounded-lg bg-accent px-4 font-bold text-on-accent active:opacity-80"
              >
                Book {slot.holes} holes
                <Icon name="out" className="h-4 w-4" />
              </a>
            </li>
          );
        })}
      </ul>

      <p className="mt-4 text-sm text-ink-2">
        {/* MemberSports has no link to a particular day. */}
        {course.platform === "MEMBERSPORTS"
          ? `Opens the course's booking page, which starts on today. Pick ${formatLongDate(date)} there.`
          : "Opens the course's own booking page. You book and pay there, with nothing added by GolfUtah."}
      </p>
    </Sheet>
  );
}
