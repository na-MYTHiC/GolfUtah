export const PREFS_KEY = "golfutah:search";

/** What the tee times tab opens to when nothing has been searched yet. */
export function savedSearch(): string {
  try {
    const query = localStorage.getItem(PREFS_KEY) ?? "";
    return query.startsWith("?") ? query : "";
  } catch {
    return "";
  }
}

/**
 * Puts the saved search in the address before the app starts, when it was
 * opened at its bare address. Run from <head> like the text size, so the
 * first list drawn is already the right one.
 */
export const SEARCH_BOOT_SCRIPT =
  `try{var q=localStorage.getItem(${JSON.stringify(PREFS_KEY)});` +
  `if(q&&q[0]==="?"&&!location.search&&location.pathname===${JSON.stringify(
    `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/`
  )})history.replaceState(null,"",location.pathname+q)}catch(e){}`;
