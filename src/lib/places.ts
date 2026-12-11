import { z } from "zod";

/**
 * Saved places (TD-2, TD-4): the church on the organization and each person's private home.
 * Shared by `PUT /api/org/church` and `PUT /api/settings` so the two can't drift. Safe to import in the browser.
 */

/** A coordinate rounded to 5 decimals (about 1 m): the same rule as trip ends in `mileage.ts`. */
export const round5 = (v: number) => Math.round(v * 1e5) / 1e5;

/** A picked place: label trimmed (whitespace collapsed) to 1–200 characters, finite coordinates in range. */
export const savedPlaceBody = z.object({
  label: z.string().transform((s) => s.trim().replace(/\s+/g, " ")).pipe(z.string().min(1).max(200)),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});
export type SavedPlaceInput = z.infer<typeof savedPlaceBody>;

export const PRECISIONS = ["address", "area"] as const;
export type Precision = (typeof PRECISIONS)[number];

/** True for a label that is only the word "Church" or "Home": the address itself must be stored, never the bare word. */
export function isBareSavedWord(label: string): boolean {
  const l = label.trim().toLowerCase();
  return l === "church" || l === "home";
}
export const BARE_WORD_ERROR = "Pick the address itself, not just “Home” or “Church”.";

/** The parts of Here that matter when it is picked as a saved place. */
export interface HereForSaved { lat: number; lon: number; label: string; name: string; saved: "church" | "home" | null; area: string }
export interface SavedPick { label: string; name: string; lat: number; lon: number; precision: Precision }

/**
 * Here picked on the Home or Church address page (SM-4j). Never the bare word "Church"/"Home" and never
 * "My location": a street or place label is an address; with only a city, the city is the label and the
 * precision is "area"; with neither there is nothing to save, so null (the Here row is disabled).
 * With `requireStreet` (the Church address page) a city alone is not enough either: null.
 */
export function savedHerePick(here: HereForSaved, saved: { church: { label: string } | null; home: { label: string } | null }, opts: { requireStreet?: boolean } = {}): SavedPick | null {
  const label = (here.saved ? saved[here.saved]?.label ?? "" : here.label).trim();
  if (label && !isBareSavedWord(label)) {
    const name = (!here.saved && here.name.trim()) || label.split(",")[0].trim();
    return { label, name, lat: here.lat, lon: here.lon, precision: "address" };
  }
  // The church address needs a street or place: a city alone is never saved as the church (user, 2026-12-11).
  if (opts.requireStreet) return null;
  const area = here.area.trim();
  if (area) return { label: area, name: area.split(",")[0].trim(), lat: here.lat, lon: here.lon, precision: "area" };
  return null;
}
