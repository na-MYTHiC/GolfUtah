/**
 * Sunrise and sunset, worked out on the phone.
 *
 * The forecast carries these too, but it arrives late, needs a signal,
 * and is one more thing that can fail — and the day's whole time axis is
 * drawn between them. This is the standard NOAA approximation, good to a
 * minute or two at Utah's latitudes.
 */
import { fromMinutes } from "./format";

const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

const offsets = new Map<string, number>();

/** Minutes Utah's clock is behind UTC on this date (420 or 360 in summer). */
export function utahOffset(date: string): number {
  const known = offsets.get(date);
  if (known !== undefined) return known;
  const noon = new Date(`${date}T19:00:00Z`);
  const hour = Number(
    noon.toLocaleTimeString("en-GB", { timeZone: "America/Denver", hour: "2-digit" }).slice(0, 2)
  );
  offsets.set(date, (19 - hour) * 60);
  return (19 - hour) * 60;
}

/** Utah wall-clock sunrise and sunset, "HH:mm". Defaults to Salt Lake City. */
export function sunTimes(date: string, lat = 40.76, lon = -111.89) {
  const [y, m, d] = date.split("-").map(Number);
  const dayOfYear = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 864e5) + 1;
  const g = ((2 * Math.PI) / 365) * (dayOfYear - 0.5);

  const eqTime =
    229.18 *
    (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) -
      0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl =
    0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);

  const hourAngle = deg(
    Math.acos(
      Math.cos(rad(90.833)) / (Math.cos(rad(lat)) * Math.cos(decl)) -
        Math.tan(rad(lat)) * Math.tan(decl)
    )
  );
  const offset = utahOffset(date);
  const at = (angle: number) => Math.round(720 - 4 * (lon + angle) - eqTime - offset);
  return { sunrise: fromMinutes(at(hourAngle)), sunset: fromMinutes(at(-hourAngle)) };
}

/** Whether a tee time is outside that day's daylight. */
export function inTheDark(time: string, sun: { sunrise: string; sunset: string }): boolean {
  return time < sun.sunrise || time >= sun.sunset;
}
