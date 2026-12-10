/**
 * The slicing layout system (docs/layout-algorithm.md §2–§4): the canvas is cut
 * in two again and again, side by side or stacked, until each photo has a frame.
 */
import { anneal, type SearchSpace } from "../anneal";
import { createRandom } from "../random";
import { emptyPacked, type PackedFrames } from "../packed";
import { scorePacked } from "../score";
import { rebuildNotYet, searchSetup, toResult, type LayoutSystem } from "../system";
import { photoRatios, type Photo, type Ratios } from "../types";
import { packTree } from "./frames";
import { applyRandomMove, randomTree } from "./moves";
import type { Tree } from "./tree";

export type SlicingData = { tree: Tree };

const FULL_CANVAS = { x: 0, y: 0, w: 1, h: 1 };

/** The search space of slicing trees for these photos, on a canvas of `canvasRatio`. */
function slicingSpace(ids: readonly string[], ratios: Ratios, canvasRatio: number, keepOrder: boolean): SearchSpace<Tree> {
  return {
    start: (rng) => randomTree(ids, rng, canvasRatio, keepOrder),
    move: applyRandomMove,
    frames: (tree) => {
      const packed = emptyPacked(ids.length);
      packTree(tree, ratios, FULL_CANVAS, packed);
      return packed;
    },
  };
}

export const slicing: LayoutSystem = {
  id: "slicing",
  arrange(photos: readonly Photo[], canvasRatio, seed, options = {}) {
    const { ids, weights, ranks, keepOrder } = searchSetup(photos, options);
    const ratios = photoRatios(photos);
    const space = slicingSpace(ids, ratios, canvasRatio, keepOrder);
    const score = (frames: PackedFrames) => scorePacked(frames, ratios, canvasRatio, weights, ranks).total;
    const best = anneal(space, score, photos.length, createRandom(seed));
    if (!best) throw new Error("Cannot arrange a layout without photos");
    const data: SlicingData = { tree: best.state };
    return toResult({ system: "slicing", frames: best.frames, data }, photos, canvasRatio, best.score);
  },
  rebuild: rebuildNotYet,
};
