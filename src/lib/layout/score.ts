/**
 * The search's score (lower = better), docs/layout-algorithm.md §3.
 * Works in canvas units: height 1, width = canvas ratio.
 */
import { ratioOf } from "./tree";
import { isLeaf, type Ratios, type Tree } from "./types";

export type ScoreWeights = {
  /** How far the tree's ratio is from the canvas ratio (drives the cropping). */
  ratio: number;
  /** How much photo areas differ from each other. */
  area: number;
  /** Points where four frames meet (or nearly). */
  crossings: number;
  /** Long straight cuts running past several frames. */
  seams: number;
};

/**
 * The ratio term is squared and scaled (see RATIO_SCALE), so even at weight 1 it
 * dominates as soon as the cropping passes a few percent: 10% costs 25.
 */
export const DEFAULT_WEIGHTS: ScoreWeights = { ratio: 1, area: 1, crossings: 0.5, seams: 0.2 };

/** A ratio misfit of this much (2%) costs 1 × the ratio weight; much less below it. */
const RATIO_SCALE = 0.02;
/** Frames more than ~1.6× (or less than ~0.6×) their fair share of the canvas are penalised extra. */
const AREA_FREE_SPREAD = Math.log(1.6);
const AREA_OUTLIER_PENALTY = 8;
/** Two cuts meeting a seam closer than this × the typical frame side count as a (near) crossing. */
const CROSSING_TOLERANCE = 0.15;
/** A cut longer than this × the typical frame side starts to count as a long seam. */
const SEAM_FREE_LENGTH = 1.5;

export type ScoreParts = { ratio: number; area: number; crossings: number; seams: number; total: number };

/** T-junction positions along each side of a block, in canvas units. */
type Sides = { left: number[]; right: number[]; top: number[]; bottom: number[] };

export function scoreTree(tree: Tree, ratios: Ratios, canvasRatio: number, weights: ScoreWeights): ScoreParts {
  // Pass 1: each block's ratio, stored by preorder index (pass 2 visits in the same order).
  const blockRatio: number[] = [];
  let photoCount = 0;
  const ratioOfBlock = (node: Tree): number => {
    const index = blockRatio.length;
    blockRatio.push(0);
    let r: number;
    if (isLeaf(node)) {
      photoCount++;
      r = ratioOf(node.photo, ratios);
    } else if (node.split === "side-by-side") {
      r = 0;
      for (const child of node.children) r += ratioOfBlock(child);
    } else {
      let inverse = 0;
      for (const child of node.children) inverse += 1 / ratioOfBlock(child);
      r = 1 / inverse;
    }
    blockRatio[index] = r;
    return r;
  };
  const rootRatio = ratioOfBlock(tree);

  const areas: number[] = [];
  let crossings = 0;
  let seams = 0;
  const typicalSide = Math.sqrt(canvasRatio / photoCount);
  const tolerance = CROSSING_TOLERANCE * typicalSide;

  // Pass 2: lays the block out in (x, y, w, h) and returns the T-junctions on its sides.
  let visit = 0;
  const walk = (node: Tree, x: number, y: number, w: number, h: number): Sides => {
    visit++;
    if (isLeaf(node)) {
      areas.push(w * h);
      return { left: [], right: [], top: [], bottom: [] };
    }
    const horizontal = node.split === "side-by-side";
    const ratio = blockRatio[visit - 1];
    const sides: Sides = { left: [], right: [], top: [], bottom: [] };
    const last = node.children.length - 1;
    let offset = 0;
    let previous: Sides | null = null;
    for (let i = 0; i <= last; i++) {
      const child = node.children[i];
      const childRatio = blockRatio[visit];
      const start = offset;
      // Side by side: width share = childRatio / ratio. Stacked: height share = ratio / childRatio.
      offset += horizontal ? (childRatio / ratio) * w : (ratio / childRatio) * h;
      const childSides = horizontal
        ? walk(child, x + start, y, offset - start, h)
        : walk(child, x, y + start, w, offset - start);
      if (previous) {
        // The cut between the previous child and this one.
        crossings += horizontal
          ? nearPairs(previous.right, childSides.left, tolerance)
          : nearPairs(previous.bottom, childSides.top, tolerance);
        const length = (horizontal ? h : w) / typicalSide;
        seams += Math.max(0, length - SEAM_FREE_LENGTH) ** 2;
        const at = horizontal ? x + start : y + start;
        if (horizontal) {
          sides.top.push(at);
          sides.bottom.push(at);
        } else {
          sides.left.push(at);
          sides.right.push(at);
        }
      }
      if (horizontal) {
        append(sides.top, childSides.top);
        append(sides.bottom, childSides.bottom);
        if (i === 0) sides.left = childSides.left;
        if (i === last) sides.right = childSides.right;
      } else {
        append(sides.left, childSides.left);
        append(sides.right, childSides.right);
        if (i === 0) sides.top = childSides.top;
        if (i === last) sides.bottom = childSides.bottom;
      }
      previous = childSides;
    }
    return sides;
  };
  walk(tree, 0, 0, canvasRatio, 1);

  const fairShare = canvasRatio / photoCount;
  const parts = {
    ratio: (Math.log(rootRatio / canvasRatio) / RATIO_SCALE) ** 2,
    area:
      areas.reduce((sum, a) => {
        const off = Math.abs(Math.log(a / fairShare));
        return sum + off ** 2 + AREA_OUTLIER_PENALTY * Math.max(0, off - AREA_FREE_SPREAD) ** 2;
      }, 0) / photoCount,
    crossings: crossings / photoCount,
    seams: seams / photoCount,
  };
  return {
    ...parts,
    total:
      weights.ratio * parts.ratio +
      weights.area * parts.area +
      weights.crossings * parts.crossings +
      weights.seams * parts.seams,
  };
}

function append(target: number[], values: number[]): void {
  for (const v of values) target.push(v);
}

/** Sum over pairs closer than `tolerance` of how close they are (1 = exactly aligned). */
function nearPairs(a: number[], b: number[], tolerance: number): number {
  let total = 0;
  for (const p of a) {
    for (const q of b) {
      const d = Math.abs(p - q);
      if (d < tolerance) total += 1 - d / tolerance;
    }
  }
  return total;
}
