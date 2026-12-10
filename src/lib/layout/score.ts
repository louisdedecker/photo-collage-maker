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
};

/**
 * The ratio term is squared and scaled (see RATIO_SCALE), so even at weight 1 it
 * dominates as soon as the cropping passes a few percent: 10% costs 25.
 */
export const DEFAULT_WEIGHTS: ScoreWeights = { ratio: 1, area: 1, crossings: 0.5, seams: 0.2, lines: 1 };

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

export type ScoreParts = { ratio: number; area: number; crossings: number; seams: number; lines: number; total: number };

export function scoreFrames(frames: Frames, ratios: Ratios, canvasRatio: number, weights: ScoreWeights): ScoreParts {
  return scorePacked(pack(frames), ratios, canvasRatio, weights);
}

/** The same score on packed frames: the search's fast path. */
export function scorePacked(frames: PackedFrames, ratios: Ratios, canvasRatio: number, weights: ScoreWeights): ScoreParts {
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
  };
  return {
    ...parts,
    total:
      weights.ratio * parts.ratio +
      weights.area * parts.area +
      weights.crossings * parts.crossings +
      weights.seams * parts.seams +
      weights.lines * parts.lines,
  };
}
