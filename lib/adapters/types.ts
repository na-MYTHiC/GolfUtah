import type { Course } from "@prisma/client";

/**
 * A single normalized tee time slot, in GolfUtah's canonical shape.
 * Every adapter's job is to translate whatever its platform returns into
 * this shape — the rest of the app never needs to know which platform a
 * course runs on.
 */
export interface NormalizedTeeTime {
  date: string; // "YYYY-MM-DD"
  time: string; // course-local, "HH:mm" 24h
  holes: 9 | 18;
  playersOpen: number;
  /**
   * Green fee per player, in cents. Green fee ONLY unless
   * priceIncludesCart says otherwise — the two must not be mixed, or the
   * app ends up calling a cart-inclusive price cheaper than a walking
   * one at the same course.
   */
  price?: number;
  /** Cart per player, in cents, when the platform quotes it separately. */
  cartFee?: number;
  /**
   * True when `price` already has a cart in it and there's no walking
   * rate to separate out — TeeItUp quotes a single greenFeeCart.
   */
  priceIncludesCart?: boolean;
  /**
   * The rate class this price belongs to, when the platform names one.
   * Utah's state-park courses quote "Non-Utah Resident", which is not
   * what a resident pays — showing the label stops the app quietly
   * quoting tourist prices.
   */
  rateName?: string;
  /**
   * Which nine the round starts on ("Front" / "Back"), when the platform
   * says. Two slots can share a time and hole count while starting on
   * different sides at different prices, so without this they look like
   * duplicates.
   */
  side?: string;
  /**
   * Which of a club's courses this is, in the club's own words, when it
   * sells more than one on the same sheet. Sand Hollow lists its
   * championship course and its nine at the same minute for different
   * prices, and nothing else tells them apart.
   */
  layout?: string;
  bookingUrl: string; // deep link to this exact slot when available
}

/**
 * Implement one of these per booking platform (ForeUp, Chronogolf,
 * MemberSports, ...). The worker (scripts/poll.ts) calls `fetchTeeTimes`
 * for every active Course on a schedule and upserts the results.
 *
 * Two implementation strategies, pick per platform:
 *  - Direct API call: reverse-engineer the JSON endpoint the platform's own
 *    booking widget calls (open the course's booking page, watch the
 *    Network tab while changing dates) and hit it with `fetch`. Faster,
 *    cheaper, and less fragile than rendering the page — prefer this.
 *  - Browser automation: only when the platform requires a real session
 *    (e.g. member-rate times behind a login) — use Playwright
 *    (lib/adapters/browser.ts) to drive an actual page.
 */
export interface TeeTimeAdapter {
  platform: Course["platform"];

  /**
   * Fetch currently available tee times for one course, for the given
   * date range (inclusive). Should throw on hard failures (network,
   * auth) rather than silently returning []; the worker decides how to
   * log/retry.
   */
  fetchTeeTimes(
    course: Course,
    range: { from: string; to: string } // "YYYY-MM-DD"
  ): Promise<NormalizedTeeTime[]>;
}
