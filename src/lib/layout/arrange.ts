/**
 * Auto-arrange: guided random search for a tree whose ratio is (almost) the
 * canvas ratio, with equal areas and no grid look (docs/layout-algorithm.md §3).
 */
import { cropPercents } from "./crop";
import { computeFrames } from "./frames";
import { createRandom } from "./random";
import { DEFAULT_WEIGHTS, scoreTree, type ScoreWeights } from "./score";
import { applyRandomMove, randomTree } from "./search";
import { photoRatios } from "./tree";
import type { Layout, Photo, Tree } from "./types";

/** Photos cropped more than this get flagged (M39). */
export const OVER_CROP = 0.1;

export type ArrangeResult = {
  layout: Layout;
  /** Share of each photo cut away (0–1), by photo id. */
  crops: Record<string, number>;
  /** Photos cropped above OVER_CROP; the layout is returned anyway. */
  overCropped: string[];
};

const START_TEMPERATURE = 0.05;
const END_TEMPERATURE = 0.0005;
const RUNS = 3;
const iterationsFor = (n: number) => 2000 + 40 * n;

export function arrange(
  photos: readonly Photo[],
  canvasRatio: number,
  seed: number,
  weights: Partial<ScoreWeights> = {},
): ArrangeResult {
  const w = { ...DEFAULT_WEIGHTS, ...weights };
  const ratios = photoRatios(photos);
  const rng = createRandom(seed);
  const score = (t: Tree) => scoreTree(t, ratios, canvasRatio, w).total;

  const ids = photos.map((p) => p.id);
  let best = randomTree(ids, rng, canvasRatio);
  let bestScore = score(best);
  const iterations = photos.length < 2 ? 0 : iterationsFor(photos.length);
  // A few independent runs: one run alone sometimes gets stuck on a poor layout.
  for (let run = 0; run < RUNS && iterations > 0; run++) {
    let current = run === 0 ? best : randomTree(ids, rng, canvasRatio);
    let currentScore = score(current);
    for (let i = 0; i < iterations; i++) {
      const temperature = START_TEMPERATURE * (END_TEMPERATURE / START_TEMPERATURE) ** (i / iterations);
      const candidate = applyRandomMove(current, rng);
      const candidateScore = score(candidate);
      const delta = candidateScore - currentScore;
      if (delta <= 0 || rng.next() < Math.exp(-delta / temperature)) {
        current = candidate;
        currentScore = candidateScore;
        if (currentScore < bestScore) {
          best = current;
          bestScore = currentScore;
        }
      }
    }
  }

  const frames = computeFrames(best, ratios);
  const crops = cropPercents(frames, photos, canvasRatio);
  return {
    layout: { tree: best, frames },
    crops,
    overCropped: photos.filter((p) => crops[p.id] > OVER_CROP).map((p) => p.id),
  };
}
