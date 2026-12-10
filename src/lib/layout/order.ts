/**
 * File-name order (spec M31, M59; docs/layout-algorithm.md §3): photos sorted
 * by file name in natural order, so IMG_2 comes before IMG_10.
 */

/** "By file name": file-name order is a soft preference. "Free": order plays no part. */
export const PHOTO_ORDERS = ["filename", "free"] as const;
export type PhotoOrder = (typeof PHOTO_ORDERS)[number];
export const DEFAULT_ORDER: PhotoOrder = "filename";

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** Natural order, case ignored; names that differ only by case still get a fixed order. */
export function naturalCompare(a: string, b: string): number {
  return collator.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);
}

/** A sorted copy, by id (the file name). */
export function sortByFileName<T extends { id: string }>(photos: readonly T[]): T[] {
  return [...photos].sort((p, q) => naturalCompare(p.id, q.id));
}

/** Each id's place in file-name order, from 0 (first) to 1 (last). */
export function fileRanks(ids: readonly string[]): Map<string, number> {
  const sorted = [...ids].sort(naturalCompare);
  const last = Math.max(1, sorted.length - 1);
  return new Map(sorted.map((id, i) => [id, i / last]));
}
