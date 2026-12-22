/**
 * Where someone has been since opening the app, for two things the
 * browser won't say: which screen Back returns to, and what the tee time
 * search looked like when they left it.
 */
import { savedSearch } from "./boot";

let here: string | null = null;
let before: string | null = null;
let search: string | null = null;

export function noteScreen(pathname: string) {
  if (pathname === here) return;
  before = here;
  here = pathname;
}

/** The screen before this one, or null if the app was opened here. */
export const previousScreen = () => before;

export const noteSearch = (query: string) => {
  search = query;
};
export const lastSearch = () => search ?? savedSearch();
