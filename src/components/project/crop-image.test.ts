import { describe, expect, it } from "vitest";
import type { TileImage } from "./collage";
import { cropOf, dragImage } from "./crop-image";

// A wide photo in a narrower frame: 1.5 frames wide, centred, full height.
const wide: TileImage = { left: -0.25, top: 0, width: 1.5, height: 1 };
// A tall photo: full width, 2 frames high, at the top.
const tall: TileImage = { left: 0, top: 0, width: 1, height: 2 };

describe("dragImage (M40: the photo moves inside its frame, the frame stays covered)", () => {
  it("moves the photo by the drag, in frame widths and heights", () => {
    expect(dragImage(wide, 0.1, 0)).toEqual({ left: -0.15, top: 0, width: 1.5, height: 1 });
    expect(dragImage(tall, 0, -0.5)).toEqual({ left: 0, top: -0.5, width: 1, height: 2 });
  });

  it("is clamped: no gap on any side", () => {
    expect(dragImage(wide, 1, 0).left).toBe(0);
    expect(dragImage(wide, -1, 0).left).toBe(-0.5);
    expect(dragImage(tall, 0, 0.3).top).toBe(0);
    expect(dragImage(tall, 0, -3).top).toBe(-1);
  });

  it("a side with nothing cropped doesn't move", () => {
    expect(dragImage(wide, 0, 0.4).top).toBe(0);
    expect(dragImage(tall, -0.2, 0).left).toBe(0);
  });
});

describe("cropOf (M41: the crop position saved in layout.json)", () => {
  it("0 = left / top edge, 0.5 = centred, 1 = right / bottom edge", () => {
    expect(cropOf(wide)).toEqual({ cropX: 0.5, cropY: 0.5 });
    expect(cropOf({ ...wide, left: 0 }).cropX).toBe(0);
    expect(cropOf({ ...wide, left: -0.5 }).cropX).toBe(1);
    expect(cropOf(tall).cropY).toBe(0);
    expect(cropOf({ ...tall, top: -1 }).cropY).toBe(1);
    expect(cropOf({ ...tall, top: -0.25 }).cropY).toBeCloseTo(0.25);
  });

  it("a side with nothing cropped is centred", () => {
    expect(cropOf(tall).cropX).toBe(0.5);
    expect(cropOf({ left: 0, top: 0, width: 1 + 1e-12, height: 1 })).toEqual({ cropX: 0.5, cropY: 0.5 });
  });
});
