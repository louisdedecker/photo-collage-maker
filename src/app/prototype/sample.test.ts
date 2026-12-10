import { describe, expect, it } from "vitest";
import { cropSummary, DEFAULT_MIX, measureFallbackRate, mixShares, samplePhotos, SHAPE_KINDS, SHAPES, shapeKind } from "./sample";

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

describe("measureFallbackRate", () => {
  it("is the share of seeds whose layout was made by another system than the one asked", async () => {
    const made = (seed: number) => (seed % 4 === 0 ? "slicing" : "pinwheel");
    const rate = await measureFallbackRate("pinwheel", [1, 2, 3, 4, 5, 6, 7, 8], made);
    expect(rate).toBe(0.25);
  });

  it("reports its progress after each seed", async () => {
    const progress: number[] = [];
    await measureFallbackRate("slicing", [1, 2, 3], () => "slicing", (done) => progress.push(done));
    expect(progress).toEqual([1, 2, 3]);
  });

  it("stops early when aborted, giving null", async () => {
    const controller = new AbortController();
    let runs = 0;
    const rate = await measureFallbackRate(
      "pinwheel",
      [1, 2, 3, 4],
      () => {
        if (++runs === 2) controller.abort();
        return "pinwheel";
      },
      undefined,
      controller.signal,
    );
    expect(rate).toBeNull();
    expect(runs).toBe(2);
  });
});

describe("shapeKind", () => {
  it("names each sample shape", () => {
    for (const shape of SHAPES) expect(shapeKind(shape.width / shape.height)).toBe(shape.kind);
  });
});
