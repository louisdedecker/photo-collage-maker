/**
 * Pinned photos (docs/layout-algorithm.md §6): after a swap, the two photos keep
 * their new place while the search rebuilds around them.
 */
import type { Random } from "./random";

/** A few tries to find a move that keeps the pins; then the state is kept as is (a refused move). */
const TRIES = 8;

/**
 * The move, restricted to moves that keep every pinned photo in its place.
 * `locate` names a photo's place in a state (e.g. its path in the tree): a move
 * is kept only when every pinned photo's place stays the same.
 */
export function keepPins<State>(
  move: (state: State, rng: Random) => State,
  locate: (state: State, photo: string) => string,
  pins: readonly string[],
): (state: State, rng: Random) => State {
  if (pins.length === 0) return move;
  return (state, rng) => {
    const places = pins.map((p) => locate(state, p));
    for (let i = 0; i < TRIES; i++) {
      const next = move(state, rng);
      if (pins.every((p, k) => locate(next, p) === places[k])) return next;
    }
    return state;
  };
}
