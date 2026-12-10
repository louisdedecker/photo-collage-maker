import { describe, expect, it } from "vitest";
import { arrange } from "./arrange";
import type { Frame, Photo } from "./types";

/** Common photo shapes, cycled: 3:2, 2:3, 4:3, 3:4, 1:1, 16:9. */
const SHAPES: Array<[number, number]> = [
  [3000, 2000],
  [2000, 3000],
  [4000, 3000],
  [3000, 4000],
  [2000, 2000],
  [1920, 1080],
];
const mixedPhotos = (n: number): Photo[] =>
  Array.from({ length: n }, (_, i) => {
    const [width, height] = SHAPES[i % SHAPES.length];
    return { id: `IMG_${i}.jpg`, width, height };
  });

const CANVAS = 4 / 3;

const median = (values: number[]) => {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/**
 * Points inside the canvas where four frames meet (a "+"), seen geometrically:
 * a frame corner with three other corners within `tolerance` (fraction of the
 * canvas height). A T-junction only brings two corners together.
 */
function fourWayCrossings(frames: Record<string, Frame>, canvasRatio: number, tolerance = 0.005): number {
  const corners: Array<[number, number]> = [];
  for (const f of Object.values(frames)) {
    for (const x of [f.x, f.x + f.w]) for (const y of [f.y, f.y + f.h]) corners.push([x * canvasRatio, y]);
  }
  const edge = 1e-9;
  const interior = corners.filter(([x, y]) => x > edge && x < canvasRatio - edge && y > edge && y < 1 - edge);
  const crowded = interior.filter(
    ([x, y]) => interior.filter(([u, v]) => Math.abs(u - x) < tolerance && Math.abs(v - y) < tolerance).length >= 4,
  );
  return crowded.length / 4;
}

describe("fourWayCrossings (test helper)", () => {
  it("finds the + in the middle of a 2 × 2 grid", () => {
    const f = (x: number, y: number): Frame => ({ x, y, w: 0.5, h: 0.5, cropX: 0.5, cropY: 0.5 });
    expect(fourWayCrossings({ a: f(0, 0), b: f(0.5, 0), c: f(0, 0.5), d: f(0.5, 0.5) }, 1)).toBe(1);
  });

  it("sees no crossing where the cuts are offset (two T-junctions)", () => {
    const frames: Record<string, Frame> = {
      a: { x: 0, y: 0, w: 0.5, h: 0.4, cropX: 0.5, cropY: 0.5 },
      c: { x: 0, y: 0.4, w: 0.5, h: 0.6, cropX: 0.5, cropY: 0.5 },
      b: { x: 0.5, y: 0, w: 0.5, h: 0.6, cropX: 0.5, cropY: 0.5 },
      d: { x: 0.5, y: 0.6, w: 0.5, h: 0.4, cropX: 0.5, cropY: 0.5 },
    };
    expect(fourWayCrossings(frames, 1)).toBe(0);
  });
});

describe("arrange", () => {
  it("the same photos and seed give the same layout", () => {
    const photos = mixedPhotos(30);
    expect(arrange(photos, CANVAS, 123)).toEqual(arrange(photos, CANVAS, 123));
  });

  it("different seeds give different layouts", () => {
    const photos = mixedPhotos(30);
    expect(arrange(photos, CANVAS, 1).layout.tree).not.toEqual(arrange(photos, CANVAS, 2).layout.tree);
  });

  it("gives every photo a frame, and the frames fill the canvas", () => {
    const photos = mixedPhotos(40);
    const { layout } = arrange(photos, CANVAS, 7);
    expect(Object.keys(layout.frames).sort()).toEqual(photos.map((p) => p.id).sort());
    const area = Object.values(layout.frames).reduce((sum, f) => sum + f.w * f.h, 0);
    expect(area).toBeCloseTo(1, 10);
  });

  it("40 mixed photos on 4:3: max crop under 10%, median under 3%", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const crops = Object.values(arrange(mixedPhotos(40), CANVAS, seed).crops);
      expect(Math.max(...crops)).toBeLessThan(0.1);
      expect(median(crops)).toBeLessThan(0.03);
    }
  });

  it("photos get roughly the same area: each between ⅓ and 3× its fair share", () => {
    for (const n of [20, 40, 100]) {
      for (const seed of [1, 2, 3]) {
        for (const f of Object.values(arrange(mixedPhotos(n), CANVAS, seed).layout.frames)) {
          const share = f.w * f.h * n;
          expect(share).toBeGreaterThan(1 / 3);
          expect(share).toBeLessThan(3);
        }
      }
    }
  });

  it("typical results have no 4-way crossing", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { layout } = arrange(mixedPhotos(40), CANVAS, seed);
      expect(fourWayCrossings(layout.frames, CANVAS)).toBe(0);
    }
  });

  it("100 photos arrange in under 1 s", () => {
    const photos = mixedPhotos(100);
    const start = performance.now();
    arrange(photos, CANVAS, 99);
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it("2 photos with an extreme panorama still get a layout, the over-cropped photo is flagged", () => {
    const photos: Photo[] = [
      { id: "pano", width: 6000, height: 1000 },
      { id: "portrait", width: 2000, height: 3000 },
    ];
    const result = arrange(photos, CANVAS, 1);
    expect(Object.keys(result.layout.frames).sort()).toEqual(["pano", "portrait"]);
    expect(result.overCropped.length).toBeGreaterThan(0);
    for (const id of result.overCropped) expect(result.crops[id]).toBeGreaterThan(0.1);
  });

  it("well-fitting photos are not flagged", () => {
    const photos: Photo[] = [
      { id: "a", width: 2000, height: 3000 },
      { id: "b", width: 2000, height: 3000 },
    ];
    expect(arrange(photos, CANVAS, 1).overCropped).toEqual([]);
  });

  it("a single photo fills the canvas", () => {
    const { layout } = arrange([{ id: "solo", width: 4000, height: 3000 }], CANVAS, 1);
    expect(layout.frames.solo).toMatchObject({ x: 0, y: 0, w: 1, h: 1 });
  });
});
