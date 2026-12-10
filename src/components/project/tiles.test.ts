import { describe, expect, it } from "vitest";
import { getLayoutSystem, type Layout } from "@/lib/layout";
import { collageTiles } from "./tiles";

const RATIO = 4 / 3;
const frame = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, cropX: 0.5, cropY: 0.5 });

describe("collageTiles (M42, M39)", () => {
  // Left half: a 2:3 photo in a 2:3 frame. Right half: a 3:1 panorama in the same 2:3 frame (cropped ~78%).
  // Bottom: a 3:2 photo in a frame 5% too wide (cropped 5%). Bottom right: a 3:2 photo in a 4:3 frame (cropped ~11%).
  const layout: Layout = {
    system: "slicing",
    frames: {
      port: frame(0, 0, 0.5, 0.5 * RATIO * 1.5),
      pano: frame(0.5, 0, 0.5, 0.5 * RATIO * 1.5),
      land: frame(0, 0.5, 1, (RATIO * 1) / (1.5 * 1.05)),
      near: frame(0.5, 0.9, 0.1, (0.1 * RATIO) / (4 / 3)),
    },
    data: null,
  };
  const photos = [
    { id: "port", width: 200, height: 300 },
    { id: "pano", width: 900, height: 300 },
    { id: "land", width: 300, height: 200 },
    { id: "near", width: 300, height: 200 },
    { id: "unplaced", width: 300, height: 200 },
  ];
  const tiles = collageTiles(layout, photos, RATIO);
  const byId = (id: string) => tiles.find((t) => t.id === id);

  it("one tile per placed photo, at its frame", () => {
    expect(tiles.map((t) => t.id)).toEqual(["port", "pano", "land", "near"]);
    expect(byId("pano")).toMatchObject({ x: 0.5, y: 0, w: 0.5 });
  });

  it("a photo cropped above 15% carries its crop share; the others none, an 11% crop included (M39)", () => {
    expect(byId("pano")!.overCrop).toBeCloseTo(1 - (2 / 3) / 3);
    expect(byId("port")!.overCrop).toBeUndefined();
    expect(byId("land")!.overCrop).toBeUndefined();
    expect(byId("near")!.overCrop).toBeUndefined();
  });

  it("a photo below the project DPI carries its DPI (M44); the others none", () => {
    const low = collageTiles(layout, photos, RATIO, { port: 180, unplaced: 10 });
    expect(low.find((t) => t.id === "port")!.lowDpi).toBe(180);
    expect(low.find((t) => t.id === "pano")!.lowDpi).toBeUndefined();
    expect(low.map((t) => t.id)).not.toContain("unplaced");
    expect(byId("port")!.lowDpi).toBeUndefined();
  });

  it("2 photos, one a panorama, after Rearrange: the layout fills the canvas and the panorama is flagged", () => {
    const two = [
      { id: "IMG_1.jpg", width: 3000, height: 2000 },
      { id: "IMG_2.jpg", width: 1000, height: 6000 },
    ];
    for (const id of ["pinwheel", "slicing"] as const) {
      const { layout: arranged, overCropped } = getLayoutSystem(id).arrange(two, RATIO, 1);
      const result = collageTiles(arranged, two, RATIO);
      const area = result.reduce((sum, t) => sum + t.w * t.h, 0);
      expect(area).toBeCloseTo(1);
      const flagged = result.filter((t) => t.overCrop !== undefined).map((t) => t.id);
      expect(overCropped).toEqual(expect.arrayContaining(flagged));
      expect(flagged).toContain("IMG_2.jpg");
    }
  });
});
