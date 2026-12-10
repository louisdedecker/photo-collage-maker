/** The interface every layout system meets (docs/layout-algorithm.md §9). */
import { cropPercents } from "./crop";
import type { ScoreWeights } from "./score";
import type { Layout, LayoutSystemId, Photo } from "./types";

/** Photos cropped more than this get flagged (M39). */
export const OVER_CROP = 0.1;

export type ArrangeOptions = { weights?: Partial<ScoreWeights> };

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
  /** Auto-arrange: same photos, canvas ratio and seed give the same layout (in one JavaScript engine). */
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
