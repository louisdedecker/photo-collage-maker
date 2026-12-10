/** Seeded random numbers (mulberry32): the same seed always gives the same sequence. */
export type Random = {
  /** A number in [0, 1). */
  next(): number;
  /** A whole number from 0 to n − 1. */
  int(n: number): number;
};

export function createRandom(seed: number): Random {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, int: (n) => Math.floor(next() * n) };
}
