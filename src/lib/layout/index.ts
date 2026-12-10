/**
 * Layout engine: pure functions, no UI and no file access.
 * Recursive split of the canvas, see docs/layout-algorithm.md.
 */
export type { Branch, Frame, Layout, Leaf, Photo, Ratios, Rect, Split, Tree } from "./types";
export { isLeaf } from "./types";
export { photoRatios, treeRatio } from "./tree";
export { computeFrames } from "./frames";
export { clampCrop, cropPercent, cropPercents, frameRatio, sourceRect, type SourceRect } from "./crop";
export { createRandom, type Random } from "./random";
export { arrange, OVER_CROP, type ArrangeResult } from "./arrange";
export { DEFAULT_WEIGHTS, type ScoreWeights } from "./score";
