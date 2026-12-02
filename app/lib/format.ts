/** Display helpers safe to import from components (no server-only imports). */

/**
 * Invisible and direction-controlling characters: zero-width marks, bidi
 * overrides/isolates, and Unicode tag characters. Rendering them raw in a
 * user-chosen name lets it reorder the text around it or impersonate another
 * player's. Strip them before anything is displayed.
 */
const INVISIBLE_CHARS =
  /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\uFEFF]|[\u{E0000}-\u{E007F}]/gu;

export const MAX_DISPLAY_NAME = 24;
/** PUBG nicknames go through the same sanitizer, so they share the cap. */
export const MAX_PUBG_NAME = MAX_DISPLAY_NAME;

/** Make an externally supplied name safe to render, or fall back if nothing survives. */
export function sanitizeDisplayName(name: string, fallback: string): string {
  const cleaned = name.replace(INVISIBLE_CHARS, "").replace(/\s+/g, " ").trim();
  return cleaned.length > 0 ? cleaned.slice(0, MAX_DISPLAY_NAME) : fallback;
}

/**
 * What to call a player on screen. Everyone knows each other by their PUBG
 * nickname, so that wins over the registered username whenever it is set.
 */
export function playerName(
  user: { pubgName?: string | null; displayName?: string | null } | null | undefined,
): string {
  return user?.pubgName || user?.displayName || "Neznámý hráč";
}

const LOCALE = "cs-CZ";

/**
 * Czech needs three plural forms where English has two:
 *   1        -> nominative singular  ("1 hráč")
 *   2, 3, 4  -> nominative plural    ("3 hráči")
 *   0, 5+    -> genitive plural      ("5 hráčů", "0 hráčů")
 * Pass the forms in that order.
 */
export function plural(count: number, one: string, few: string, many: string): string {
  if (count === 1) return one;
  if (count >= 2 && count <= 4) return few;
  return many;
}

/** "3 hráči" — the number and its correctly inflected noun. */
export function withCount(
  count: number,
  one: string,
  few: string,
  many: string,
): string {
  return `${count.toLocaleString(LOCALE)} ${plural(count, one, few, many)}`;
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return value.toLocaleString(LOCALE);
}

export function formatDecimal(value: number | null | undefined, digits = 2): string {
  if (value === null || value === undefined) return "—";
  // Czech uses a decimal comma.
  return value.toLocaleString(LOCALE, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

/** Deliberately coarse — these are LAN-night timescales. */
export function formatAgo(iso: string | null | undefined): string {
  if (!iso) return "nikdy";

  const minutes = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return "právě teď";
  // "před" takes the instrumental case: před 1 minutou / 3 minutami.
  if (minutes < 60) return `před ${withCount(minutes, "minutou", "minutami", "minutami")}`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `před ${withCount(hours, "hodinou", "hodinami", "hodinami")}`;

  return `před ${withCount(Math.floor(hours / 24), "dnem", "dny", "dny")}`;
}
