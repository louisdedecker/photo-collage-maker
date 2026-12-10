import { describe, expect, it } from "vitest";
import { edgeToEdgeLines } from "../lines";
import { mixedPhotos } from "../test-helpers";
import type { Photo } from "../types";
import { slicing } from "../slicing";
import { leafIds } from "../slicing/tree";
import { pinwheel, type PinwheelData } from "./index";

const CANVAS = 4 / 3;

describe("pinwheel system", () => {
  it("usually makes a pinwheel for 40 mixed photos, with five blocks holding every photo", () => {
    const photos = mixedPhotos(40);
    let made = 0;
    for (const seed of [1, 2, 3, 4, 5]) {
      const { layout } = pinwheel.arrange(photos, CANVAS, seed);
      if (layout.system !== "pinwheel") continue;
      made++;
      const { blocks } = layout.data as PinwheelData;
      expect(blocks).toHaveLength(5);
      expect(blocks.flatMap((b) => leafIds(b)).sort()).toEqual(photos.map((p) => p.id).sort());
    }
    expect(made).toBeGreaterThanOrEqual(4);
  });

  it("a pinwheel has no line running edge to edge across the canvas", () => {
    for (const n of [20, 40, 100]) {
      for (const seed of [1, 2, 3]) {
        const { layout } = pinwheel.arrange(mixedPhotos(n), CANVAS, seed);
        if (layout.system === "pinwheel") expect(edgeToEdgeLines(layout.frames)).toEqual([]);
      }
    }
  });

  it("fewer than 5 photos: falls back to the slicing layout", () => {
    const photos: Photo[] = [
      { id: "a", width: 2000, height: 3000 },
      { id: "b", width: 3000, height: 2000 },
    ];
    const result = pinwheel.arrange(photos, CANVAS, 1);
    expect(result.layout.system).toBe("slicing");
    expect(Object.keys(result.layout.frames).sort()).toEqual(["a", "b"]);
  });

  it("an extreme panorama that no pinwheel fits well: falls back to the slicing layout", () => {
    // a 12:1 panorama and four portraits
    const photos: Photo[] = [
      { id: "pano", width: 12000, height: 1000 },
      ...[1, 2, 3, 4].map((i) => ({ id: `portrait${i}`, width: 2000, height: 3000 })),
    ];
    for (const seed of [1, 2, 3]) {
      const result = pinwheel.arrange(photos, CANVAS, seed);
      expect(result.layout.system).toBe("slicing");
      expect(result).toEqual(slicing.arrange(photos, CANVAS, seed));
    }
  });
});
