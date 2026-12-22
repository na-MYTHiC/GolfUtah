/**
 * Carries the party size into the handoff, using whichever parameter the
 * destination speaks: ForeUp's `players`, Chronogolf's `groupSize`. Set
 * only on a link that already has it (or ForeUp's own schedule_id), so
 * nothing is invented for a system that wouldn't understand it.
 */
export function withPlayers(url: string, players: number): string {
  if (players <= 1) return url;
  try {
    const parsed = new URL(url);
    const param = parsed.searchParams.has("schedule_id")
      ? "players"
      : parsed.searchParams.has("groupSize")
        ? "groupSize"
        : null;
    if (!param) return url;
    parsed.searchParams.set(param, String(players));
    return parsed.toString();
  } catch {
    return url;
  }
}

/** Google Maps, by name: the coordinates here are only town-level. */
export const mapsUrl = (name: string, city: string) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${city} Utah`)}`;
