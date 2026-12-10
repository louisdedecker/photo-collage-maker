/**
 * The search's score (lower = better), docs/layout-algorithm.md §3, §9.
 * Computed on frames, so every layout system is judged the same way.
 * Works in canvas units: height 1, width = canvas ratio.
 */
import { findLines, isEdgeToEdge } from "./lines";
import { pack, type PackedFrames } from "./packed";
import type { Frames, Ratios } from "./types";

export type ScoreWeights = {
  /** How far each frame's shape is from its photo's (drives the cropping). */
  ratio: number;
  /** How much photo areas differ from each other. */
  area: number;
  /** Points where four frames meet (or nearly). */
  crossings: number;
  /** Long straight lines running past several frames. */
  seams: number;
  /** Lines that run edge to edge across the whole canvas (a slicing layout's first cut). */
  lines: number;
  /** How far photos sit from their place in file-name order (only with file ranks, i.e. the "By file name" order). */
  order: number;
};

/**
 * The ratio term is squared and scaled (see RATIO_SCALE), so even at weight 1 it
 * dominates as soon as the cropping passes a few percent: 10% costs 25.
 */
export const DEFAULT_WEIGHTS: ScoreWeights = { ratio: 1, area: 1, crossings: 0.5, seams: 0.2, lines: 1, order: 0.5 };

/** A ratio misfit of this much (2%) costs 1 × the ratio weight; much less below it. */
const RATIO_SCALE = 0.02;
/** Frames more than ~1.6× (or less than ~0.6×) their fair share of the canvas are penalised extra. */
const AREA_FREE_SPREAD = Math.log(1.6);
const AREA_OUTLIER_PENALTY = 8;
/** Past ~2.5× (or under ~0.4×) the penalty gets steep: M34 allows 3× (⅓×) at most. */
const AREA_LIMIT = Math.log(2.5);
const AREA_LIMIT_PENALTY = 400;
/** Two cuts meeting a line closer than this × the typical frame side count as a (near) crossing. */
const CROSSING_TOLERANCE = 0.15;
/** A line longer than this × the typical frame side starts to count as a long seam. */
const SEAM_FREE_LENGTH = 1.5;

export type ScoreParts = {
  ratio: number;
  area: number;
  crossings: number;
  seams: number;
  lines: number;
  order: number;
  total: number;
};

/** Each photo's place in file-name order, 0 (first) to 1 (last): see `fileRanks`. */
export type FileRanks = ReadonlyMap<string, number>;

/** The score; `ranks` turns on the file-order part (left out: the "Free" order). */
export function scoreFrames(frames: Frames, ratios: Ratios, canvasRatio: number, weights: ScoreWeights, ranks?: FileRanks): ScoreParts {
  return scorePacked(pack(frames), ratios, canvasRatio, weights, ranks);
}

/** The same score on packed frames: the search's fast path. */
export function scorePacked(
  frames: PackedFrames,
  ratios: Ratios,
  canvasRatio: number,
  weights: ScoreWeights,
  ranks?: FileRanks,
): ScoreParts {
  const { ids, rects } = frames;
  const photoCount = ids.length;
  const fairShare = canvasRatio / photoCount;
  const typicalSide = Math.sqrt(fairShare);
  const tolerance = CROSSING_TOLERANCE * typicalSide;

  let ratio = 0;
  let area = 0;
  for (let i = 0; i < photoCount; i++) {
    const photoRatio = ratios.get(ids[i]);
    if (photoRatio === undefined) throw new Error(`Unknown photo in layout: ${ids[i]}`);
    const w = rects[4 * i + 2] * canvasRatio;
    const h = rects[4 * i + 3];
    ratio += (Math.log((photoRatio * h) / w) / RATIO_SCALE) ** 2;
    const off = Math.abs(Math.log((w * h) / fairShare));
    area +=
      off ** 2 +
      AREA_OUTLIER_PENALTY * Math.max(0, off - AREA_FREE_SPREAD) ** 2 +
      AREA_LIMIT_PENALTY * Math.max(0, off - AREA_LIMIT) ** 2;
  }

  let crossings = 0;
  let seams = 0;
  let lines = 0;
  const list = findLines(frames, canvasRatio);
  const { junctions } = list;
  for (let i = 0; i < list.count; i++) {
    // Pairs of junctions on opposite sides closer than `tolerance`, by how close (1 = exactly aligned).
    const start = list.start[i];
    const middle = start + list.beforeCount[i];
    const end = middle + list.afterCount[i];
    for (let p = start; p < middle; p++) {
      for (let q = middle; q < end; q++) {
        const d = Math.abs(junctions[p] - junctions[q]);
        if (d < tolerance) crossings += 1 - d / tolerance;
      }
    }
    seams += Math.max(0, (list.to[i] - list.from[i]) / typicalSide - SEAM_FREE_LENGTH) ** 2;
    if (isEdgeToEdge(list, i, canvasRatio)) lines++;
  }

  const parts = {
    ratio: ratio / photoCount,
    area: area / photoCount,
    crossings: crossings / photoCount,
    seams: seams / photoCount,
    lines,
    order: ranks && weights.order > 0 ? fileOrder(frames, ranks, typicalSide) : 0,
  };
  return {
    ...parts,
    total:
      weights.ratio * parts.ratio +
      weights.area * parts.area +
      weights.crossings * parts.crossings +
      weights.seams * parts.seams +
      weights.lines * parts.lines +
      weights.order * parts.order,
  };
}

/** Reused between calls: the search scores thousands of layouts. */
let keyBuffer = new Float64Array(128);

/**
 * How far the frames' reading order is from file-name order: 0 = read exactly in
 * file-name order, about 1 = no relation. Frames are read like text, from the
 * top-left to the bottom-right by their centre, in rows about one typical frame
 * high; the rows are slanted (one row down = one canvas width across), so moving
 * a frame a little always changes its place a little. A frame's place is its
 * reading key scaled to 0 (first frame) – 1 (last frame): close to its rank in
 * reading order, without the cost of sorting.
 */
function fileOrder({ ids, rects }: PackedFrames, ranks: FileRanks, typicalSide: number): number {
  const n = ids.length;
  if (n < 2) return 0;
  if (keyBuffer.length < n) keyBuffer = new Float64Array(2 * n);
  const keys = keyBuffer;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < n; i++) {
    const key = (rects[4 * i + 1] + rects[4 * i + 3] / 2) / typicalSide + rects[4 * i] + rects[4 * i + 2] / 2;
    keys[i] = key;
    if (key < min) min = key;
    if (key > max) max = key;
  }
  const span = max - min || 1;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const rank = ranks.get(ids[i]);
    if (rank === undefined) throw new Error(`Unknown photo in layout: ${ids[i]}`);
    sum += ((keys[i] - min) / span - rank) ** 2;
  }
  // A random order averages 1/6 per photo: scaled so it costs about 1.
  return (6 * sum) / n;
}
