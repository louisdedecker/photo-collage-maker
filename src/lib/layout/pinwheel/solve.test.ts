import { describe, expect, it } from "vitest";
import { blockRects, solvePinwheel } from "./solve";

/** Block ratios of a known pinwheel: canvas 1.5 × 1, block 5 from x 0.5 to 1.0 and y 0.4 to 0.6. */
const W = 1.5;
const known = { left: 0.5, right: 1, top: 0.4, bottom: 0.6 };
const ratios = [
  known.right / known.top, // 1: top left
  (W - known.right) / known.bottom, // 2: right
  (W - known.left) / (1 - known.bottom), // 3: bottom right
  known.left / (1 - known.top), // 4: left
  (known.right - known.left) / (known.bottom - known.top), // 5: centre
];

describe("solvePinwheel", () => {
  it("recovers the pinwheel's outer ratio and inner lines from the five block ratios", () => {
    const s = solvePinwheel(ratios)!;
    expect(s.ratio).toBeCloseTo(W, 10);
    expect(s.lines.left).toBeCloseTo(known.left / W, 10);
    expect(s.lines.right).toBeCloseTo(known.right / W, 10);
    expect(s.lines.top).toBeCloseTo(known.top, 10);
    expect(s.lines.bottom).toBeCloseTo(known.bottom, 10);
  });

  it("gives null when no pinwheel fits (a block would get a negative size)", () => {
    // blocks 1 and 3 (the wide arms) very narrow: block 5's top would sit below its bottom
    expect(solvePinwheel([0.1, 3, 0.1, 3, 1])).toBeNull();
  });
});

describe("blockRects", () => {
  it("each block's rectangle has its block's ratio and they tile the canvas", () => {
    const s = solvePinwheel(ratios)!;
    const rects = blockRects(s.lines);
    rects.forEach((r, i) => expect((r.w * s.ratio) / r.h).toBeCloseTo(ratios[i], 10));
    expect(rects.reduce((sum, r) => sum + r.w * r.h, 0)).toBeCloseTo(1, 10);
  });
});
