/**
 * Courses whose published times look wrong but can't be proved wrong
 * from here. The times still show; a note asks people to call first.
 *
 * Cove View: from 22 December 2026 its booking system offered the same
 * 174 times a day, Christmas included, from 6:00 AM to 8:20 PM with every
 * place open. That looks like a summer sheet nobody is managing. Take it
 * off this list once the course confirms its hours or the sheet changes.
 */
const UNCONFIRMED = new Set(["cove-view-golf-course"]);

export const CALL_FIRST =
  "Call the course to confirm before you go. These times may not match its winter hours.";

export const needsCall = (slug: string): boolean => UNCONFIRMED.has(slug);
