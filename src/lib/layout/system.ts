/** The interface every layout system meets (docs/layout-algorithm.md §9). */
import { cropPercents } from "./crop";
import { DEFAULT_ORDER, fileRanks, sortByFileName, type PhotoOrder } from "./order";
import { DEFAULT_WEIGHTS, scoreFrames, type FileRanks, type ScoreWeights } from "./score";
import type { SingleChange } from "./slicing/local";
import { photoRatios, type Layout, type LayoutSystemId, type Photo } from "./types";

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

/** A local change to a layout (docs/layout-algorithm.md §6). */
export type LayoutChange =
  | { kind: "swap"; a: string; b: string }
  | { kind: "add"; photos: readonly Photo[] }
  | { kind: "remove"; id: string }
  /** A photo overwritten with a new file (M23c): `previous` is its id and size before; its new size is in `photos`. */
  | { kind: "replace"; previous: Photo };

/** Ratios closer than this (relative) count as the same proportions: an overwrite keeps the frame (M23c). */
export const SAME_RATIO = 0.005;

const sameRatio = (a: number, b: number) => Math.abs(a / b - 1) <= SAME_RATIO;

export type RebuildOptions = {
  /** A group whose photos are cropped above this widens to a bigger one (default OVER_CROP; −1 forces widening up to the whole canvas). */
  overCrop?: number;
};

export type RebuildResult = ArrangeResult & {
  /** Photos whose frames were rebuilt; every other frame is unchanged. */
  rebuilt: string[];
};

export type LayoutSystem = {
  id: LayoutSystemId;
  /** Rearrange: same photos, canvas ratio and seed give the same layout (in one JavaScript engine). */
  arrange(photos: readonly Photo[], canvasRatio: number, seed: number, options?: ArrangeOptions): ArrangeResult;
  /**
   * Local rebuild after a swap, add or remove; the layout must have been made by this system.
   * `photos` = every photo of the layout after the change (with an add: the added ones included).
   */
  rebuild(
    layout: Layout,
    change: LayoutChange,
    photos: readonly Photo[],
    canvasRatio: number,
    seed: number,
    options?: RebuildOptions,
  ): RebuildResult;
};

/** Crops and over-crop flags for a finished layout. */
export function toResult(layout: Layout, photos: readonly Photo[], canvasRatio: number, score: number): ArrangeResult {
  const crops = cropPercents(layout.frames, photos, canvasRatio);
  return { layout, crops, overCropped: photos.filter((p) => crops[p.id] > OVER_CROP).map((p) => p.id), score };
}

/** One step of a local rebuild, for a layout made by one system. */
export type RebuildStep = (
  layout: Layout,
  change: SingleChange,
  photos: readonly Photo[],
  canvasRatio: number,
  seed: number,
  overCrop: number,
) => { layout: Layout; rebuilt: Iterable<string> };

/**
 * A local rebuild, one step at a time: a swap, a remove and a replace are one step; an add
 * places its photos one after another. A replaced photo's crop goes back to centred; with the
 * same proportions as before, nothing else changes (M23c). Each step goes to the system that made
 * the layout at that point (`steps`), since a pinwheel can fall back to slicing
 * when it rebuilds the whole canvas. Crops and the score are for the final layout.
 */
export function rebuildInSteps(
  steps: Partial<Record<LayoutSystemId, RebuildStep>>,
  layout: Layout,
  change: LayoutChange,
  photos: readonly Photo[],
  canvasRatio: number,
  seed: number,
  options: RebuildOptions = {},
): RebuildResult {
  const overCrop = options.overCrop ?? OVER_CROP;
  let current = layout;
  let singles: SingleChange[];
  if (change.kind === "add") singles = change.photos.map((p) => ({ kind: "add", id: p.id }));
  else if (change.kind === "swap") singles = change.a === change.b ? [] : [change];
  else if (change.kind === "remove") singles = [change];
  else {
    const { id, width, height } = change.previous;
    const photo = photos.find((p) => p.id === id);
    if (!photo || !layout.frames[id]) throw new Error(`Photo not in the layout: ${id}`);
    current = { ...layout, frames: { ...layout.frames, [id]: { ...layout.frames[id], cropX: 0.5, cropY: 0.5 } } };
    singles = sameRatio(photo.width / photo.height, width / height) ? [] : [{ kind: "replace", id }];
  }
  const pending = new Set(change.kind === "add" ? change.photos.map((p) => p.id) : []);
  const rebuilt = new Set<string>();
  singles.forEach((single, i) => {
    const step = steps[current.system];
    if (!step) throw new Error(`Cannot rebuild a ${current.system} layout here`);
    if (single.kind === "add") pending.delete(single.id);
    const placed = photos.filter((p) => !pending.has(p.id));
    const result = step(current, single, placed, canvasRatio, seed + i, overCrop);
    current = result.layout;
    for (const id of result.rebuilt) rebuilt.add(id);
  });
  const score = scoreFrames(current.frames, photoRatios(photos), canvasRatio, { ...DEFAULT_WEIGHTS, order: 0 });
  return { ...toResult(current, photos, canvasRatio, score.total), rebuilt: [...rebuilt] };
}
