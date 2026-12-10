import { describe, expect, it } from "vitest";
import type { Tile } from "./collage";
import { swapTiles } from "./swap-tiles";

const RATIO = 4 / 3;
// A 3:2 photo filling a landscape frame exactly, and a 2:3 photo cropped top and bottom in a square frame.
const land: Tile = { id: "a", x: 0, y: 0, w: 0.5, h: 0.5 * RATIO * (2 / 3), image: { left: 0, top: 0, width: 1, height: 1 } };
const port: Tile = { id: "b", x: 0.5, y: 0, w: 0.5, h: 0.5 * RATIO, image: { left: 0, top: -0.25, width: 1, height: 1.5 } };
const other: Tile = { id: "c", x: 0, y: 0.5, w: 1, h: 0.5, image: { left: 0, top: 0, width: 1, height: 1 } };

describe("swapTiles (M36, shown while the swap is saved)", () => {
  const swapped = swapTiles([land, port, other], "a", "b", RATIO);
  const byId = (id: string) => swapped.find((t) => t.id === id)!;

  it("each photo takes the other's frame; the rest stays", () => {
    expect(byId("a")).toMatchObject({ x: port.x, y: port.y, w: port.w, h: port.h });
    expect(byId("b")).toMatchObject({ x: land.x, y: land.y, w: land.w, h: land.h });
    expect(byId("c")).toBe(other);
  });

  it("each photo covers its new frame, centred, at its own proportions", () => {
    // 3:2 photo in a square frame: full height, 1.5 frames wide, centred.
    expect(byId("a").image.width).toBeCloseTo(1.5);
    expect(byId("a").image.height).toBeCloseTo(1);
    expect(byId("a").image.left).toBeCloseTo(-0.25);
    expect(byId("a").image.top).toBeCloseTo(0);
    // 2:3 photo in a 3:2 frame: full width, 2.25 frames high, centred.
    expect(byId("b").image.width).toBeCloseTo(1);
    expect(byId("b").image.height).toBeCloseTo(2.25);
    expect(byId("b").image.left).toBeCloseTo(0);
    expect(byId("b").image.top).toBeCloseTo(-0.625);
  });

  it("an unknown photo or the same photo: the tiles as they are", () => {
    const tiles = [land, port];
    expect(swapTiles(tiles, "a", "x", RATIO)).toBe(tiles);
    expect(swapTiles(tiles, "a", "a", RATIO)).toBe(tiles);
  });
});
