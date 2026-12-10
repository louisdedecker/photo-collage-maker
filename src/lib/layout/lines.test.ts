import { describe, expect, it } from "vitest";
import { edgeToEdgeLines, interiorLines } from "./lines";
import { frame } from "./test-helpers";

describe("interiorLines", () => {
  it("finds the + of a 2 × 2 grid as two full lines with aligned junctions", () => {
    const frames = { a: frame(0, 0, 0.5, 0.5), b: frame(0.5, 0, 0.5, 0.5), c: frame(0, 0.5, 0.5, 0.5), d: frame(0.5, 0.5, 0.5, 0.5) };
    const lines = interiorLines(frames, 2);
    const horizontal = lines.find((l) => l.horizontal)!;
    expect(horizontal).toMatchObject({ at: 0.5, from: 0, to: 2, before: [1], after: [1] });
    const vertical = lines.find((l) => !l.horizontal)!;
    expect(vertical).toMatchObject({ at: 1, from: 0, to: 1, before: [0.5], after: [0.5] });
    expect(lines).toHaveLength(2);
  });

  it("a T-junction: the cut below doesn't continue above", () => {
    // a on top, b and c side by side below it
    const frames = { a: frame(0, 0, 1, 0.5), b: frame(0, 0.5, 0.3, 0.5), c: frame(0.3, 0.5, 0.7, 0.5) };
    const lines = interiorLines(frames, 1);
    const horizontal = lines.find((l) => l.horizontal)!;
    expect(horizontal.before).toEqual([]);
    expect(horizontal.after).toEqual([0.3]);
    const vertical = lines.find((l) => !l.horizontal)!;
    expect(vertical).toMatchObject({ at: 0.3, from: 0.5, to: 1 });
  });

  it("ignores the canvas border", () => {
    expect(interiorLines({ a: frame(0, 0, 1, 1) }, 1.5)).toEqual([]);
  });
});

describe("edgeToEdgeLines", () => {
  it("gives the lines that run across the whole canvas, as canvas fractions", () => {
    const frames = { a: frame(0, 0, 0.4, 1), b: frame(0.4, 0, 0.6, 0.5), c: frame(0.4, 0.5, 0.6, 0.5) };
    expect(edgeToEdgeLines(frames)).toEqual([{ x1: 0.4, y1: 0, x2: 0.4, y2: 1 }]);
  });

  it("finds none in a pinwheel", () => {
    const frames = {
      one: frame(0, 0, 0.6, 0.4),
      two: frame(0.6, 0, 0.4, 0.6),
      three: frame(0.4, 0.6, 0.6, 0.4),
      four: frame(0, 0.4, 0.4, 0.6),
      five: frame(0.4, 0.4, 0.2, 0.2),
    };
    expect(edgeToEdgeLines(frames)).toEqual([]);
  });
});
