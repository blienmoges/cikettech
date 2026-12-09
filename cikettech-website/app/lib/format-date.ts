import type { Locale } from "./locale";

/**
 * Formats a stored date ("Oct 12, 2023", "2026-11-20", or an ISO timestamp)
 * for the visitor's language. Amharic uses Amharic month names on the
 * Gregorian calendar (e.g. "ኦክቶበር 12 2023"). Unparseable values are shown as-is.
 */
export function formatDate(value: string | undefined | null, locale: Locale): string {
  if (!value) return "";
  const parsed = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00` : value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString(locale === "am" ? "am-ET" : "en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
