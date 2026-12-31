/**
 * Checks the search itself: what's kept, what's merged, what's hidden.
 *
 *   npx tsx scripts/test-search.ts
 */
import { groupTimes, optionsNow, search, busyness, originFor } from "../lib/search";
import { NO_FILTERS, parseFilters, toQuery, type Filters } from "../lib/filters";
import { inTheDark, sunTimes } from "../lib/sun";
import { roundEvent } from "../lib/calendar";
import { withPlayers } from "../lib/booking";
import { COURSES } from "../lib/courses.data";
import { trim, type Round } from "../lib/rounds";
import { markSeen, slotKey } from "../lib/seen";
import { regionOf } from "../lib/regions";
import type { StaticCourse, StaticSlot } from "../lib/static-data";

let failures = 0;
function check(name: string, got: unknown, want: unknown = true): void {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`}`);
  if (!ok) failures++;
}

const slot = (time: string, o: Partial<StaticSlot> = {}): StaticSlot => ({
  time, holes: 18, spots: 4, price: 5000, url: "https://x/", ...o,
});
const course = (slug: string, slots: StaticSlot[], o: Partial<StaticCourse> = {}): StaticCourse => ({
  id: `X:${slug}`, name: slug, slug, city: "Provo", county: "Utah", platform: "FOREUP",
  bookingUrl: "https://x/", lat: 40.23, lon: -111.66, slots, ...o,
});
const TODAY = "2026-12-21";
const now = { date: TODAY, time: "10:00", epochMs: 0 };
const f = (q = ""): Filters => parseFilters(new URLSearchParams(q), TODAY);
const run = (cs: StaticCourse[], q = "", date = TODAY, starred: string[] = [], origin: { lat: number; lon: number } | null = null) =>
  search(cs, date, f(q), now, origin, new Set(starred));
const times = (r: ReturnType<typeof run>) => r.results.flatMap((c) => c.times.map((t) => t.time));

console.log("one entry per tee time");
const merged = groupTimes([
  slot("11:00", { holes: 18, price: 3600 }),
  slot("11:00", { holes: 9, price: 1800, spots: 2 }),
  slot("09:00"),
  slot("11:00", { holes: 9, price: 1800, spots: 3 }),
]);
check("9 and 18 at one minute are one time, sorted", merged.map((t) => [t.time, t.options.length]), [["09:00", 1], ["11:00", 2]]);
check("prices span both", [merged[1].low, merged[1].high], [1800, 3600]);
check("a duplicate keeps the roomier copy", merged[1].options[0].spots, 3);
check("no price stays unknown", groupTimes([slot("09:00", { price: null })])[0].low, null);

console.log("\nwhat's shown");
const a = course("a", [slot("09:59"), slot("10:00"), slot("10:01"), slot("14:00", { spots: 2 })]);
check("started times are gone, the current minute included", times(run([a])), ["10:01", "14:00"]);
check("tomorrow keeps the morning", times(run([a], "date=2026-12-22", "2026-12-22")).length, 4);
check("a group needs room", times(run([a], "players=3")), ["10:01"]);
check("the window includes both ends", times(run([a], "from=10:01&to=14:00")), ["10:01", "14:00"]);
check("a price limit drops unpriced times", times(run([course("b", [slot("12:00", { price: null }), slot("13:00")])], "maxPrice=60")), ["13:00"]);
const late = course("late", [slot("07:00"), slot("12:40"), slot("13:20"), slot("14:40", { holes: 9 }), slot("13:20", { holes: 9 }), slot("16:00", { holes: 9 })]);
const lit = run([late], "light=1", "2026-12-22");
check("before dark: not before sunrise, and only rounds that finish", lit.results[0].times.map((t) => [t.time, t.options.map((o) => o.holes)]), [["12:40", [18]], ["13:20", [9]], ["14:40", [9]]]);
check("only dark times left means filtered, not quiet", run([course("n", [slot("18:00")])], "light=1").filteredOut.length, 1);
check("the map survives a shared link", toQuery(f("light=1&view=map"), TODAY), "?light=1&view=map");
check("all gone means quiet, not filtered", run([course("c", [slot("08:00")])]).quiet.length, 1);
check("a failed read is unreachable, not quiet", run([course("d", [], { error: "x" })]).unreachable.length, 1);
check("a time that doesn't fit is filtered", run([a], "holes=9").filteredOut.length, 1);
check("the ribbon still sees outside the window", run([a], "from=13:00").allDay[0].times.length, 2);

console.log("\norder and place");
const near = course("near", [slot("12:00")]);
const far = course("far", [slot("12:00", { price: 100 })], { lat: 37.1, lon: -113.5, county: "Washington" });
const here = { lat: 40.23, lon: -111.66 };
const order = (q: string, starred: string[] = []) => run([far, near], q, TODAY, starred, here).results.map((r) => r.course.slug);
check("nearest first", order(""), ["near", "far"]);
check("starred before nearest", order("", ["far"]), ["far", "near"]);
check("only after-dark times goes last", run([course("night", [slot("19:00")]), course("z-day", [slot("12:00")])]).results.map((r) => r.course.slug), ["z-day", "night"]);
check("cheapest per hole", order("sort=price"), ["far", "near"]);
check("radius", order("radius=30"), ["near"]);
check("region", order("region=st-george"), ["far"]);
check("starred only", order("starred=1", ["near"]), ["near"]);
check("a chosen city beats the phone's position", originFor(f("near=St.%20George"), here)?.city, "St. George");
check("$20 for 9 is not cheaper than $36 for 18",
  run([course("nine", [slot("12:00", { holes: 9, price: 2000 })]), course("full", [slot("12:00", { price: 3600 })])], "sort=price").results[0].course.slug, "full");
check("every course is in a region", COURSES.filter((c) => !regionOf(c.county)).map((c) => c.slug), []);

console.log("\naddresses");
check("an unfiltered search has no query", toQuery(f(), TODAY), "");
const full = "date=2026-12-23&players=3&holes=9&from=10%3A00&to=13%3A59&maxPrice=40&near=Provo&radius=30&starred=1&sort=price&view=time";
check("a full one survives the round trip", toQuery(f(full), TODAY), `?${full}`);
check("yesterday's link opens today", f("date=2026-12-20").date, TODAY);
check("so does one past the last day", f("date=2027-01-15").date, TODAY);
check("nonsense is ignored", toQuery(f("date=zz&players=99x&holes=7&from=25:00&maxPrice=-4&radius=abc&sort=hm"), TODAY), "");
check("old part-of-day links still work", [f("when=midday").from, f("when=midday").to], ["12:00", "16:59"]);
check("old links that repeat the place as text", [f("q=Layton&near=Layton&radius=30").q, f("q=Washington&county=Washington").q, f("q=Ledges").q], ["", "", "Ledges"]);
check("clearing leaves the day alone", toQuery({ ...f(full), ...NO_FILTERS, sort: "nearest", view: "course" }, TODAY), "?date=2026-12-23");

console.log("\ndaylight and handoff");
check("solstice", sunTimes("2026-12-21"), { sunrise: "07:48", sunset: "17:03" });
check("midsummer", sunTimes("2026-06-21"), { sunrise: "05:56", sunset: "21:02" });
check("6:40 PM in December is dark", inTheDark("18:40", sunTimes("2026-12-21")));
check("bars count courses, not times", busyness(run([course("x", [slot("12:00"), slot("12:10")]), near]).results, 720, 780), [2, 0]);
check("or times when asked", busyness(run([course("x", [slot("12:00"), slot("12:10")])]).results, 720, 780, 30, "time"), [2, 0]);
check("ForeUp gets the party size", withPlayers("https://foreupsoftware.com/x?schedule_id=1", 3), "https://foreupsoftware.com/x?schedule_id=1&players=3");
check("a link that doesn't take one is untouched", withPlayers("https://x.com/a?b=1", 3), "https://x.com/a?b=1");
const event = roundEvent({ id: "a:1", courseSlug: "a", courseName: "Old Mill, SLC", date: "2026-07-04", time: "08:30", holes: 18, price: 1, bookingUrl: "", booked: true, savedAt: "2026-07-01T00:00:00Z" });
check("summer calendar times are in UTC-6", /DTSTART:20260704T143000Z/.test(event));
check("commas are escaped", /Old Mill\\, SLC/.test(event));

console.log("\na tapped time, in newer data");
const tapped = groupTimes([slot("09:00", { holes: 9, price: 2000 }), slot("09:00", { price: 4000 })])[0];
const spotsNow = (slots: StaticSlot[]) => optionsNow(tapped, slots).map((o) => o && [o.price, o.spots]);
check("one taken, one left", spotsNow([slot("09:00", { price: 4000, spots: 2 })]), [null, [4000, 2]]);
check("a new price is followed", spotsNow([slot("09:00", { holes: 9, price: 2500 }), slot("09:00", { price: 4000 })]), [[2500, 4], [4000, 4]]);
check("all gone", spotsNow([slot("09:10")]), [null, null]);
const two = groupTimes([slot("09:00", { layout: "Links", price: 5000 }), slot("09:00", { layout: "Championship", price: 9000 })])[0];
check("another course's time doesn't stand in", optionsNow(two, [slot("09:00", { layout: "Championship", price: 9000 })]).map((o) => o?.layout ?? null), [null, "Championship"]);

console.log("\nkept on the phone");
const round = (i: number, booked: boolean) => ({ id: String(i), booked }) as Round;
const many = Array.from({ length: 130 }, (_, i) => round(i, i === 129));
check("a booked round outlives a hundred looks", [trim(many).length, trim(many).at(-1)?.id, trim(many)[0].id], [100, "129", "0"]);
const kept = new Map<string, string>();
let writes = 0;
Object.assign(globalThis, { localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { writes++; kept.set(k, v); } } });
const at = 1_800_000_000_000;
kept.set("golfutah:seen", JSON.stringify({ days: { [TODAY]: { "a|09:00|18|": 0, "a|09:10|18|": at - 60_000 } } }));
const k = (t: string) => slotKey("a", t, 18);
check("badges survive the shorter keys", [...markSeen(TODAY, [k("09:00"), k("09:10"), k("09:20")], at)], [k("09:10"), k("09:20")]);
writes = 0;
check("and stay put while they're new", markSeen(TODAY, [k("09:00"), k("09:10"), k("09:20")], at + 60_000).size, 2);
check("without writing the same thing again", writes, 0);
check("then expire", markSeen(TODAY, [k("09:00"), k("09:10"), k("09:20")], at + 16 * 60_000).size, 0);
check("a first look has nothing new", markSeen("2026-12-22", [k("09:00")], at).size, 0);

console.log(failures ? `\n${failures} failed` : "\nall passed");
process.exit(failures ? 1 : 0);
