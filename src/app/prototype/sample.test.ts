import { describe, expect, it } from "vitest";
import type { Layout } from "@/lib/layout";
import { cropSummary, DEFAULT_MIX, firstCuts, mixShares, samplePhotos, SHAPE_KINDS, SHAPES, shapeKind } from "./sample";

describe("samplePhotos", () => {
  it("makes the requested number of photos with unique ids", () => {
    const photos = samplePhotos(40, 1);
    expect(photos).toHaveLength(40);
    expect(new Set(photos.map((p) => p.id)).size).toBe(40);
  });

  it("gives the same photos for the same seed and different ones for another seed", () => {
    expect(samplePhotos(40, 7)).toEqual(samplePhotos(40, 7));
    expect(samplePhotos(40, 7)).not.toEqual(samplePhotos(40, 8));
  });

  it("mixes every shape by default, panoramic portraits and landscapes included", () => {
    const ratios = new Set(samplePhotos(100, 3).map((p) => p.width / p.height));
    for (const shape of SHAPES) expect(ratios).toContain(shape.width / shape.height);
    expect(SHAPE_KINDS).toEqual(["portrait", "square", "landscape", "panoramaPortrait", "panoramaLandscape"]);
  });

  it("only uses the kinds in the mix with a weight above 0", () => {
    const photos = samplePhotos(100, 3, { portrait: 1, square: 0, panoramaPortrait: 1 });
    const kinds = new Set(photos.map((p) => shapeKind(p.width / p.height)));
    expect(kinds).toEqual(new Set(["portrait", "panoramaPortrait"]));
  });

  it("gives each kind a share of the photos in line with its weight", () => {
    const photos = samplePhotos(1000, 5, { portrait: 9, square: 1 });
    const portraits = photos.filter((p) => shapeKind(p.width / p.height) === "portrait").length;
    expect(portraits).toBeGreaterThan(850);
    expect(portraits).toBeLessThan(950);
  });

  it("makes no photos when the mix is empty", () => {
    expect(samplePhotos(40, 1, {})).toEqual([]);
  });
});

describe("mixShares", () => {
  it("gives each kind its share of the total weight", () => {
    expect(mixShares({ portrait: 3, landscape: 1 })).toEqual({ portrait: 0.75, landscape: 0.25 });
  });

  it("has every kind in the default mix, panoramas the rarest", () => {
    const shares = mixShares(DEFAULT_MIX);
    expect(Object.keys(shares).sort()).toEqual([...SHAPE_KINDS].sort());
    expect(shares.panoramaPortrait).toBeLessThan(shares.square!);
  });
});

describe("cropSummary", () => {
  it("gives the max and median crop", () => {
    expect(cropSummary({ a: 0.01, b: 0.05, c: 0.02 })).toEqual({ max: 0.05, median: 0.02 });
  });

  it("averages the two middle values for an even count", () => {
    expect(cropSummary({ a: 0.01, b: 0.03, c: 0.02, d: 0.1 })).toEqual({ max: 0.1, median: 0.025 });
  });

  it("is zero when there are no photos", () => {
    expect(cropSummary({})).toEqual({ max: 0, median: 0 });
  });
});

describe("firstCuts", () => {
  const frame = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, cropX: 0.5, cropY: 0.5 });

  it("gives the full-height lines between the root's side-by-side children", () => {
    const layout: Layout = {
      tree: {
        split: "side-by-side",
        children: [{ photo: "a" }, { split: "stacked", children: [{ photo: "b" }, { photo: "c" }] }, { photo: "d" }],
      },
      frames: { a: frame(0, 0, 0.3, 1), b: frame(0.3, 0, 0.4, 0.5), c: frame(0.3, 0.5, 0.4, 0.5), d: frame(0.7, 0, 0.3, 1) },
    };
    const cuts = firstCuts(layout);
    expect(cuts).toHaveLength(2);
    expect(cuts[0]).toMatchObject({ x1: 0.3, y1: 0, x2: 0.3, y2: 1 });
    expect(cuts[1].x1).toBeCloseTo(0.7);
  });

  it("gives full-width lines for a stacked root", () => {
    const layout: Layout = {
      tree: { split: "stacked", children: [{ photo: "a" }, { photo: "b" }] },
      frames: { a: frame(0, 0, 1, 0.4), b: frame(0, 0.4, 1, 0.6) },
    };
    expect(firstCuts(layout)).toEqual([{ x1: 0, y1: 0.4, x2: 1, y2: 0.4 }]);
  });

  it("has no cut for a single photo", () => {
    expect(firstCuts({ tree: { photo: "a" }, frames: { a: frame(0, 0, 1, 1) } })).toEqual([]);
  });
});

describe("shapeKind", () => {
  it("names each sample shape", () => {
    for (const shape of SHAPES) expect(shapeKind(shape.width / shape.height)).toBe(shape.kind);
  });
});
