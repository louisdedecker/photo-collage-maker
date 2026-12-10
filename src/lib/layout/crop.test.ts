import { describe, expect, it } from "vitest";
import { clampCrop, cropPercent, cropPercents, frameRatio, sourceRect } from "./crop";
import { computeFrames } from "./frames";
import { photoRatios } from "./tree";
import type { Frame, Photo } from "./types";

const frame = (f: Partial<Frame>): Frame => ({ x: 0, y: 0, w: 1, h: 1, cropX: 0.5, cropY: 0.5, ...f });

describe("frameRatio", () => {
  it("is the frame's real shape on a canvas of the given ratio", () => {
    expect(frameRatio(frame({ w: 0.5, h: 1 }), 4 / 3)).toBeCloseTo(2 / 3);
  });
});

describe("cropPercent", () => {
  it("is 0 when the frame has the photo's shape", () => {
    expect(cropPercent(1.5, 1.5)).toBe(0);
  });

  it("is the share of the photo cut away: a frame 5% narrower crops 5%", () => {
    expect(cropPercent(1.5, 1.5 * 0.95)).toBeCloseTo(0.05);
  });

  it("is the same whether the frame is too wide or too narrow", () => {
    expect(cropPercent(1.5, 1.5 / 0.95)).toBeCloseTo(0.05);
  });

  it("a tree squeezed by 5% to the canvas crops every photo by 5%", () => {
    // two 2:3 portraits side by side: ratio 4/3; on a canvas 5% narrower
    const photos: Photo[] = [
      { id: "a", width: 2000, height: 3000 },
      { id: "b", width: 2000, height: 3000 },
    ];
    const tree = { split: "side-by-side" as const, children: [{ photo: "a" }, { photo: "b" }] };
    const frames = computeFrames(tree, photoRatios(photos));
    const crops = cropPercents(frames, photos, (4 / 3) * 0.95);
    expect(crops.a).toBeCloseTo(0.05);
    expect(crops.b).toBeCloseTo(0.05);
  });
});

describe("sourceRect", () => {
  const landscape = { width: 3000, height: 2000 };

  it("draws the whole photo when the frame has its shape", () => {
    expect(sourceRect(landscape, frame({ w: 1, h: 1 }), 1.5)).toEqual({ x: 0, y: 0, w: 3000, h: 2000 });
  });

  it("a centred crop cuts equally from both sides", () => {
    // square frame on a 3:2 photo: keep the full height, 2000 px wide, centred
    const r = sourceRect(landscape, frame({ w: 1, h: 1 }), 1);
    expect(r).toEqual({ x: 500, y: 0, w: 2000, h: 2000 });
  });

  it("cropX 0 shows the left edge, cropX 1 the right edge", () => {
    expect(sourceRect(landscape, frame({ cropX: 0 }), 1).x).toBe(0);
    expect(sourceRect(landscape, frame({ cropX: 1 }), 1).x).toBe(1000);
  });

  it("cropY moves the window up and down when the frame is wider than the photo", () => {
    // 3:1 frame on a 3:2 photo: full width, 1000 px high
    expect(sourceRect(landscape, frame({ cropY: 0 }), 3)).toEqual({ x: 0, y: 0, w: 3000, h: 1000 });
    expect(sourceRect(landscape, frame({ cropY: 1 }), 3)).toEqual({ x: 0, y: 1000, w: 3000, h: 1000 });
  });

  it("crop values outside 0–1 are clamped, so the frame is always fully covered", () => {
    expect(sourceRect(landscape, frame({ cropX: -2 }), 1)).toEqual({ x: 0, y: 0, w: 2000, h: 2000 });
    expect(sourceRect(landscape, frame({ cropX: 7 }), 1)).toEqual({ x: 1000, y: 0, w: 2000, h: 2000 });
  });
});

describe("clampCrop", () => {
  it("keeps a crop position between 0 and 1", () => {
    expect(clampCrop(-0.2)).toBe(0);
    expect(clampCrop(0.3)).toBe(0.3);
    expect(clampCrop(1.4)).toBe(1);
  });
});
