/**
 * The guided random search shared by every layout system (simulated annealing,
 * docs/layout-algorithm.md §3). A system gives it a random start, a random move
 * and "to frames"; the search scores the frames and keeps the best state.
 */
import type { Random } from "./random";
import { unpack, type PackedFrames } from "./packed";
import type { Frames } from "./types";

export type SearchSpace<State> = {
  /** A random starting state, or null when the system can't make one. */
  start(rng: Random): State | null;
  /** A small random change; never changes the state it's given. */
  move(state: State, rng: Random): State;
  /** The state's frames, or null when the state has no valid layout (the move is then refused). */
  frames(state: State): PackedFrames | null;
};

export type SearchResult<State> = { state: State; frames: Frames; score: number };

const START_TEMPERATURE = 0.05;
const END_TEMPERATURE = 0.0005;
/** A few independent runs: one run alone sometimes gets stuck on a poor layout. */
const RUNS = 3;
const iterationsFor = (photoCount: number) => (photoCount < 2 ? 0 : 2000 + 40 * photoCount);

/**
 * The best state found, or null when no run could start. `iterations` per run:
 * by default enough for a whole layout of `photoCount` photos.
 */
export function anneal<State>(
  space: SearchSpace<State>,
  score: (frames: PackedFrames) => number,
  photoCount: number,
  rng: Random,
  iterations = iterationsFor(photoCount),
): SearchResult<State> | null {
  let best: Candidate<State> | null = null;
  for (let run = 0; run < RUNS; run++) {
    const state = space.start(rng);
    const frames = state === null ? null : space.frames(state);
    if (state === null || frames === null) continue;
    let current: Candidate<State> = { state, frames, score: score(frames) };
    if (!best || current.score < best.score) best = current;
    for (let i = 0; i < iterations; i++) {
      const temperature = START_TEMPERATURE * (END_TEMPERATURE / START_TEMPERATURE) ** (i / iterations);
      const candidate = space.move(current.state, rng);
      const candidateFrames = space.frames(candidate);
      if (candidateFrames === null) continue;
      const candidateScore = score(candidateFrames);
      const delta = candidateScore - current.score;
      if (delta <= 0 || rng.next() < Math.exp(-delta / temperature)) {
        current = { state: candidate, frames: candidateFrames, score: candidateScore };
        if (current.score < best.score) best = current;
      }
    }
    if (iterations === 0) break; // nothing to search: one start is enough
  }
  return best && { ...best, frames: unpack(best.frames) };
}

type Candidate<State> = { state: State; frames: PackedFrames; score: number };
