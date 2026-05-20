import clsx, { type ClassValue } from "clsx";

/** Concatenate conditional class names. */
export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

/** Format a number as ILS without decimals when whole, with 2 otherwise. */
export function formatILS(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  const decimals = Number.isInteger(rounded) ? 0 : 2;
  return `₪${rounded.toFixed(decimals)}`;
}

/** Format an ISO date as a short Hebrew-readable date (e.g. "1 במאי 2026"). */
export function formatHebrewDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("he-IL", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

/**
 * Estimate a "humane" typing duration for a message. Scales with character
 * count so short replies feel quick and longer thoughts feel composed.
 *
 *   typingFor("תשבי?")            ≈  1100ms (floor)
 *   typingFor("הא, מצאתי משהו שכואב.")  ≈ ~1100ms
 *   typingFor("שלום, בדקתי את הקבלה שלך. שופרסל דיל, רמת גן, 14 מוצרים.") ≈ ~2900ms
 *
 * Caller can pass a multiplier (eg 1.4 for heavier composing) — used by
 * evidence cards and the summary block so they read as "Meital working".
 */
export function typingFor(text: string, multiplier = 1): number {
  const chars = text.length;
  const raw = chars * 45 * multiplier;
  return Math.max(1100, Math.min(4500, Math.round(raw)));
}
