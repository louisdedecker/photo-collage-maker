import { describe, expect, it } from "vitest";
import { edgeToEdgeLines } from "../lines";
import { mixedPhotos } from "../test-helpers";
import type { Photo } from "../types";
import { slicing, type SlicingData } from "./index";
import { leafIds } from "./tree";

const CANVAS = 4 / 3;

describe("slicing system", () => {
  it("says it made the layout and keeps its tree in data", () => {
    const photos = mixedPhotos(12);
    const { layout } = slicing.arrange(photos, CANVAS, 1);
    expect(layout.system).toBe("slicing");
    expect(leafIds((layout.data as SlicingData).tree).sort()).toEqual(photos.map((p) => p.id).sort());
  });

  it("its first cut runs across the whole canvas", () => {
    for (const seed of [1, 2, 3]) {
      expect(edgeToEdgeLines(slicing.arrange(mixedPhotos(40), CANVAS, seed).layout.frames).length).toBeGreaterThan(0);
    }
  });

  it("2 photos with an extreme panorama still get a layout, the over-cropped photo is flagged", () => {
    const photos: Photo[] = [
      { id: "pano", width: 6000, height: 1000 },
      { id: "portrait", width: 2000, height: 3000 },
    ];
    const result = slicing.arrange(photos, CANVAS, 1);
    expect(Object.keys(result.layout.frames).sort()).toEqual(["pano", "portrait"]);
    expect(result.overCropped.length).toBeGreaterThan(0);
    for (const id of result.overCropped) expect(result.crops[id]).toBeGreaterThan(0.1);
  });
});
