/**
 * Layout engine: pure functions, no UI and no file access (docs/layout-algorithm.md).
 * Code outside the engine picks a layout system from the registry and only ever
 * sees frames; it never reads a layout's `data`.
 */
export type { Frame, Frames, Layout, LayoutSystemId, Photo, Rect } from "./types";
export { getLayoutSystem, LAYOUT_SYSTEM_IDS, DEFAULT_LAYOUT_SYSTEM } from "./registry";
export {
  OVER_CROP,
  type ArrangeOptions,
  type ArrangeResult,
  type LayoutChange,
  type LayoutSystem,
  type RebuildOptions,
  type RebuildResult,
} from "./system";
export { addPhotos, removePhoto, replacePhoto, swapPhotos, type RebuildContext } from "./rebuild";
export { DEFAULT_WEIGHTS, type ScoreWeights } from "./score";
export { DEFAULT_ORDER, PHOTO_ORDERS, naturalCompare, sortByFileName, type PhotoOrder } from "./order";
export { edgeToEdgeLines, type Line } from "./lines";
export { OVER_CROP_WARNING, clampCrop, cropPercent, cropPercents, frameRatio, imageBox, sourceRect, type ImageBox, type SourceRect } from "./crop";
export { createRandom, type Random } from "./random";
