import { describe, expect, it } from "vitest";
import { createRandom } from "./random";

const take = (seed: number, n: number) => {
  const rng = createRandom(seed);
  return Array.from({ length: n }, () => rng.next());
};

describe("createRandom", () => {
  it("the same seed gives the same sequence", () => {
    expect(take(42, 20)).toEqual(take(42, 20));
  });

  it("different seeds give different sequences", () => {
    expect(take(1, 20)).not.toEqual(take(2, 20));
  });

  it("numbers are in [0, 1)", () => {
    for (const n of take(7, 1000)) {
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);
    }
  });

  it("int(n) gives whole numbers from 0 to n − 1, each of them", () => {
    const rng = createRandom(3);
    const seen = new Set<number>();
    for (let i = 0; i < 500; i++) seen.add(rng.int(5));
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4]);
  });
});
