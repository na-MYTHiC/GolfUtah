import type { Round } from "./rounds";
import { ROUND_MINUTES } from "./weather";
import { toMinutes } from "./format";
import { utahOffset } from "./sun";

/** A round as a calendar event, in UTC so no zone tables are needed. */
export function roundEvent(round: Round): string {
  const [y, m, d] = round.date.split("-").map(Number);
  const start = Date.UTC(y, m - 1, d, 0, toMinutes(round.time) + utahOffset(round.date));
  const length = ROUND_MINUTES[round.holes === 9 ? 9 : 18] * 60_000;
  const stamp = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d+/g, "");
  const text = (s: string) => s.replace(/[\\,;]/g, "\\$&");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//GolfUtah//EN",
    "BEGIN:VEVENT",
    `UID:${round.id.replace(/[^\w-]/g, "-")}@golfutah`,
    `DTSTAMP:${stamp(Date.parse(round.savedAt) || start)}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(start + length)}`,
    `SUMMARY:${text(`Golf at ${round.courseName}`)}`,
    `LOCATION:${text(`${round.courseName}, Utah`)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

/** Hands the event to the phone's share sheet, or downloads it. */
export async function saveToCalendar(round: Round) {
  const file = new File([roundEvent(round)], "tee-time.ics", { type: "text/calendar" });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      // Closing the share sheet isn't a failure.
      if ((e as Error).name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
