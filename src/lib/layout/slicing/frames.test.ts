import { describe, expect, it } from "vitest";
import { computeFrames } from "./frames";
import { photoRatios, type Frame, type Photo } from "../types";
import type { Tree } from "./tree";

const photos: Photo[] = [
  { id: "a", width: 2000, height: 3000 },
  { id: "b", width: 3000, height: 2000 },
  { id: "c", width: 3000, height: 2000 },
  { id: "d", width: 1000, height: 1000 },
];
const ratios = photoRatios(photos);

const tree: Tree = {
  split: "side-by-side",
  children: [
    { photo: "a" },
    {
      split: "stacked",
      children: [{ photo: "b" }, { split: "side-by-side", children: [{ photo: "c" }, { photo: "d" }] }],
    },
  ],
};

function overlapArea(p: Frame, q: Frame): number {
  const w = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x);
  const h = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y);
  return Math.max(0, w) * Math.max(0, h);
}

describe("computeFrames", () => {
  it("gives one frame per photo in the tree", () => {
    expect(Object.keys(computeFrames(tree, ratios)).sort()).toEqual(["a", "b", "c", "d"]);
  });

  it("frames fill the whole canvas: their areas sum to 1 and they stay inside it", () => {
    const frames = Object.values(computeFrames(tree, ratios));
    const area = frames.reduce((sum, f) => sum + f.w * f.h, 0);
    expect(area).toBeCloseTo(1, 10);
    for (const f of frames) {
      expect(f.x).toBeGreaterThanOrEqual(0);
      expect(f.y).toBeGreaterThanOrEqual(0);
      expect(f.x + f.w).toBeLessThanOrEqual(1 + 1e-12);
      expect(f.y + f.h).toBeLessThanOrEqual(1 + 1e-12);
    }
  });

  it("frames don't overlap", () => {
    const frames = Object.values(computeFrames(tree, ratios));
    for (let i = 0; i < frames.length; i++) {
      for (let j = i + 1; j < frames.length; j++) {
        expect(overlapArea(frames[i], frames[j])).toBeCloseTo(0, 12);
      }
    }
  });

  it("side by side splits the width by ratio, stacked splits the height by 1/ratio", () => {
    const frames = computeFrames(
      { split: "side-by-side", children: [{ photo: "a" }, { photo: "b" }] },
      ratios,
    );
    // a: 2/3, b: 3/2 → a gets (2/3) / (2/3 + 3/2) of the width
    expect(frames.a).toMatchObject({ x: 0, y: 0, h: 1 });
    expect(frames.a.w).toBeCloseTo((2 / 3) / (2 / 3 + 3 / 2));
    expect(frames.b.x).toBeCloseTo(frames.a.w);

    const stacked = computeFrames({ split: "stacked", children: [{ photo: "b" }, { photo: "d" }] }, ratios);
    // b: 1/1.5, d: 1/1 → b gets (2/3) / (2/3 + 1) of the height
    expect(stacked.b.h).toBeCloseTo((2 / 3) / (2 / 3 + 1));
    expect(stacked.d.y).toBeCloseTo(stacked.b.h);
  });

  it("the default crop is centred", () => {
    for (const f of Object.values(computeFrames(tree, ratios))) {
      expect(f).toMatchObject({ cropX: 0.5, cropY: 0.5 });
    }
  });

  it("lays the tree out inside a given rectangle of the canvas", () => {
    const frames = computeFrames(
      { split: "side-by-side", children: [{ photo: "b" }, { photo: "c" }] },
      ratios,
      { x: 0.5, y: 0.25, w: 0.5, h: 0.5 },
    );
    expect(frames.b).toMatchObject({ x: 0.5, y: 0.25, w: 0.25, h: 0.5 });
    expect(frames.c).toMatchObject({ x: 0.75, y: 0.25, w: 0.25, h: 0.5 });
  });
});
