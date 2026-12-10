/** The interface every layout system meets (docs/layout-algorithm.md §9). */
import { cropPercents } from "./crop";
import { DEFAULT_ORDER, fileRanks, sortByFileName, type PhotoOrder } from "./order";
import { DEFAULT_WEIGHTS, type FileRanks, type ScoreWeights } from "./score";
import type { Layout, LayoutSystemId, Photo } from "./types";

/** Photos cropped more than this get flagged (M39). */
export const OVER_CROP = 0.1;

export type ArrangeOptions = {
  weights?: Partial<ScoreWeights>;
  /** "filename" (default): file-name order is a soft preference (M31, M59). "free": order plays no part. */
  order?: PhotoOrder;
};

/** What every system's search needs from the options. */
export type SearchSetup = {
  /** Photo ids: in file-name order with "filename", as given with "free". */
  ids: string[];
  weights: ScoreWeights;
  /** File ranks for the score's file-order part; undefined with "free". */
  ranks: FileRanks | undefined;
  /** Whether the random start keeps `ids` in order (file-name order) instead of shuffling them. */
  keepOrder: boolean;
};

export function searchSetup(photos: readonly Photo[], options: ArrangeOptions = {}): SearchSetup {
  const byName = (options.order ?? DEFAULT_ORDER) === "filename";
  const weights = { ...DEFAULT_WEIGHTS, ...options.weights };
  if (!byName) return { ids: photos.map((p) => p.id), weights: { ...weights, order: 0 }, ranks: undefined, keepOrder: false };
  const ids = sortByFileName(photos).map((p) => p.id);
  return { ids, weights, ranks: fileRanks(ids), keepOrder: true };
}

export type ArrangeResult = {
  layout: Layout;
  /** Share of each photo cut away (0–1), by photo id. */
  crops: Record<string, number>;
  /** Photos cropped above OVER_CROP; the layout is returned anyway. */
  overCropped: string[];
  /** The layout's score (lower = better), comparable between systems. */
  score: number;
};

/** A local change to a layout (Task 6). */
export type LayoutChange =
  | { kind: "swap"; a: string; b: string }
  | { kind: "add"; photos: readonly Photo[] }
  | { kind: "remove"; id: string };

export type LayoutSystem = {
  id: LayoutSystemId;
  /** Rearrange: same photos, canvas ratio and seed give the same layout (in one JavaScript engine). */
  arrange(photos: readonly Photo[], canvasRatio: number, seed: number, options?: ArrangeOptions): ArrangeResult;
  /** Local rebuild after a swap, add or remove; the layout must have been made by this system. */
  rebuild(layout: Layout, change: LayoutChange, photos: readonly Photo[], canvasRatio: number, seed: number): ArrangeResult;
};

/** Crops and over-crop flags for a finished layout. */
export function toResult(layout: Layout, photos: readonly Photo[], canvasRatio: number, score: number): ArrangeResult {
  const crops = cropPercents(layout.frames, photos, canvasRatio);
  return { layout, crops, overCropped: photos.filter((p) => crops[p.id] > OVER_CROP).map((p) => p.id), score };
}

export const rebuildNotYet = (): never => {
  throw new Error("Local rebuild comes with Task 6");
};
