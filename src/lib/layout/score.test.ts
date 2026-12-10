import { describe, expect, it } from "vitest";
import { DEFAULT_WEIGHTS, scoreFrames } from "./score";
import { frame } from "./test-helpers";

const ratios = (entries: Record<string, number>) => new Map(Object.entries(entries));
/** File ranks for photos named so that `names` is their file-name order. */
const ranksOf = (names: string[]) => new Map(names.map((name, i) => [name, i / (names.length - 1)]));

describe("scoreFrames", () => {
  it("two portraits side by side on 4:3: no cropping, equal areas", () => {
    const frames = { a: frame(0, 0, 0.5, 1), b: frame(0.5, 0, 0.5, 1) };
    const parts = scoreFrames(frames, ratios({ a: 2 / 3, b: 2 / 3 }), 4 / 3, DEFAULT_WEIGHTS);
    expect(parts.ratio).toBeCloseTo(0, 10);
    expect(parts.area).toBeCloseTo(0, 10);
  });

  it("ratio misfit costs (log misfit ÷ 2%)², averaged over the photos", () => {
    // squares in frames 2% too wide each
    const frames = { a: frame(0, 0, 0.5, 1), b: frame(0.5, 0, 0.5, 1) };
    const r = (2 * 1.02 * 0.5) / 1; // frame ratio on a canvas of ratio 2.04 = 1.02
    const parts = scoreFrames(frames, ratios({ a: 1, b: 1 }), 2 * 1.02, DEFAULT_WEIGHTS);
    expect(parts.ratio).toBeCloseTo((Math.log(r) / 0.02) ** 2, 6);
  });

  it("unequal areas cost more than equal ones", () => {
    const equal = scoreFrames({ a: frame(0, 0, 0.5, 1), b: frame(0.5, 0, 0.5, 1) }, ratios({ a: 1, b: 1 }), 2, DEFAULT_WEIGHTS);
    const unequal = scoreFrames({ a: frame(0, 0, 0.2, 1), b: frame(0.2, 0, 0.8, 1) }, ratios({ a: 0.4, b: 1.6 }), 2, DEFAULT_WEIGHTS);
    expect(unequal.area).toBeGreaterThan(equal.area);
  });

  it("a frame past 2.5× its fair share costs steeply more (M34 allows 3× at most)", () => {
    const cost = (small: number) =>
      scoreFrames(
        { a: frame(0, 0, small, 1), b: frame(small, 0, 1 - small, 1) },
        ratios({ a: small * 4, b: (1 - small) * 4 }),
        4,
        DEFAULT_WEIGHTS,
      ).area;
    // shares: small 0.3 → 0.6× and 1.4×; small 0.12 → 0.24× and 1.76×, past the limit below
    expect(cost(0.12) / cost(0.3)).toBeGreaterThan(50);
  });

  it("a + crossing is penalised, two offset T-junctions are not", () => {
    const r = ratios({ a: 1, b: 1, c: 1, d: 1 });
    const grid = { a: frame(0, 0, 0.5, 0.5), b: frame(0.5, 0, 0.5, 0.5), c: frame(0, 0.5, 0.5, 0.5), d: frame(0.5, 0.5, 0.5, 0.5) };
    const offset = { a: frame(0, 0, 0.5, 0.4), c: frame(0, 0.4, 0.5, 0.6), b: frame(0.5, 0, 0.5, 0.6), d: frame(0.5, 0.6, 0.5, 0.4) };
    expect(scoreFrames(grid, r, 1, DEFAULT_WEIGHTS).crossings).toBeGreaterThan(0);
    expect(scoreFrames(offset, r, 1, DEFAULT_WEIGHTS).crossings).toBe(0);
  });

  it("counts lines that run edge to edge across the canvas", () => {
    const r = ratios({ a: 1, b: 1, c: 1 });
    const columns = { a: frame(0, 0, 1 / 3, 1), b: frame(1 / 3, 0, 1 / 3, 1), c: frame(2 / 3, 0, 1 / 3, 1) };
    expect(scoreFrames(columns, r, 3, DEFAULT_WEIGHTS).lines).toBe(2);
  });

  it("total adds up the weighted parts", () => {
    const frames = { a: frame(0, 0, 0.3, 1), b: frame(0.3, 0, 0.7, 1) };
    const weights = { ratio: 1, area: 2, crossings: 3, seams: 4, lines: 5, order: 6 };
    const p = scoreFrames(frames, ratios({ a: 1, b: 1 }), 2, weights, ranksOf(["b", "a"]));
    expect(p.order).toBeGreaterThan(0);
    expect(p.total).toBeCloseTo(p.ratio + 2 * p.area + 3 * p.crossings + 4 * p.seams + 5 * p.lines + 6 * p.order, 10);
  });

  describe("file order", () => {
    // Four squares in a 2 × 2 grid on a square canvas: reading order a, b, c, d.
    const grid = { a: frame(0, 0, 0.5, 0.5), b: frame(0.5, 0, 0.5, 0.5), c: frame(0, 0.5, 0.5, 0.5), d: frame(0.5, 0.5, 0.5, 0.5) };
    const r = ratios({ a: 1, b: 1, c: 1, d: 1 });
    const order = (names: string[]) => scoreFrames(grid, r, 1, DEFAULT_WEIGHTS, ranksOf(names)).order;

    it("is 0 when the frames are read in file-name order (top-left to bottom-right)", () => {
      expect(order(["a", "b", "c", "d"])).toBe(0);
    });

    it("grows the further photos sit from their file-name place; reversed costs most", () => {
      const oneSwap = order(["b", "a", "c", "d"]);
      const reversed = order(["d", "c", "b", "a"]);
      expect(oneSwap).toBeGreaterThan(0);
      expect(reversed).toBeGreaterThan(oneSwap);
    });

    it("is 0 without file ranks or with weight 0 (the Free order)", () => {
      expect(scoreFrames(grid, r, 1, DEFAULT_WEIGHTS).order).toBe(0);
      const free = scoreFrames(grid, r, 1, { ...DEFAULT_WEIGHTS, order: 0 }, ranksOf(["d", "c", "b", "a"]));
      expect(free.order).toBe(0);
    });
  });
});
