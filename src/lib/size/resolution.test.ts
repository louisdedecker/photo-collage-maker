import { describe, expect, it } from "vitest";
import { effectiveDpi, lowResolution } from "./resolution";

const cm = (width: number, height: number, dpi = 300) => ({ width, height, unit: "cm" as const, dpi });
const frame = (x: number, y: number, w: number, h: number, cropX = 0.5, cropY = 0.5) => ({ x, y, w, h, cropX, cropY });

describe("effectiveDpi (M44): the original's pixels in its source rectangle ÷ the frame's size in inches", () => {
  it("a photo filling the whole canvas: its width ÷ the canvas width in inches", () => {
    // 64 cm at 300 dpi = 7559 px wide; 640 px over 64 cm ≈ 25.4 dpi.
    expect(effectiveDpi({ width: 640, height: 480 }, frame(0, 0, 1, 1), cm(64, 48))).toBeCloseTo((640 * 300) / 7559);
  });

  it("only the pixels the frame shows count: a cropped photo has fewer", () => {
    // A 4:3 photo in a square frame of half the canvas width: 3000 of its 4000 px are used.
    const square = frame(0, 0, 0.5, 0.5 * (4 / 3));
    // Half of 64 cm = 32 cm ≈ 12.6 in; 3000 px over it.
    expect(effectiveDpi({ width: 4000, height: 3000 }, square, cm(64, 48))).toBeCloseTo(3000 / (0.5 * 7559 / 300));
  });

  it("doesn't depend on where the crop window sits", () => {
    const left = frame(0, 0, 0.5, 0.5 * (4 / 3), 0, 0.5);
    const right = frame(0, 0, 0.5, 0.5 * (4 / 3), 1, 0.5);
    const photo = { width: 4000, height: 3000 };
    expect(effectiveDpi(photo, left, cm(64, 48))).toBeCloseTo(effectiveDpi(photo, right, cm(64, 48)));
  });

  it("a smaller print of the same shape raises it; the project DPI doesn't change it", () => {
    const photo = { width: 640, height: 480 };
    const whole = frame(0, 0, 1, 1);
    expect(effectiveDpi(photo, whole, cm(16, 12))).toBeCloseTo(4 * effectiveDpi(photo, whole, cm(64, 48)), 0);
    expect(effectiveDpi(photo, whole, cm(64, 48, 150))).toBeCloseTo(effectiveDpi(photo, whole, cm(64, 48, 300)), 0);
  });

  it("in px: the frame's pixels at export are the size itself", () => {
    // 2000 px wide canvas at 200 dpi = 10 in; a 1000 px photo across it = 100 dpi.
    const px = { width: 2000, height: 1500, unit: "px" as const, dpi: 200 };
    expect(effectiveDpi({ width: 1000, height: 750 }, frame(0, 0, 1, 1), px)).toBeCloseTo(100);
  });
});

describe("lowResolution (M44): the photos below the project DPI, with their DPI rounded", () => {
  // Two photos side by side on a 64 × 48 cm canvas, each frame 32 × 48 cm (2:3).
  const frames = { small: frame(0, 0, 0.5, 1), big: frame(0.5, 0, 0.5, 1) };
  const photos = [
    { id: "small", width: 640, height: 960 },
    { id: "big", width: 4000, height: 6000 },
    { id: "unplaced", width: 10, height: 10 },
  ];

  it("lists only placed photos under the DPI", () => {
    // small: 640 px over 32 cm (12.6 in) ≈ 51 dpi; big: 4000 px ≈ 318 dpi.
    expect(lowResolution(frames, photos, cm(64, 48))).toEqual({ small: 51 });
  });

  it("a smaller print of the same shape clears the warning", () => {
    // At 6.4 × 4.8 cm: small ≈ 508 dpi.
    expect(lowResolution(frames, photos, cm(6.4, 4.8))).toEqual({});
  });

  it("a lower project DPI clears it, a higher one adds photos", () => {
    expect(lowResolution(frames, photos, cm(64, 48, 50))).toEqual({});
    expect(lowResolution(frames, photos, cm(64, 48, 600))).toEqual({ small: 51, big: 318 });
  });

  it("exactly the project DPI (after rounding) is no warning", () => {
    // 1 in wide canvas at 300 dpi, a 300 px photo across it.
    const px = { width: 300, height: 300, unit: "px" as const, dpi: 300 };
    expect(lowResolution({ a: frame(0, 0, 1, 1) }, [{ id: "a", width: 300, height: 300 }], px)).toEqual({});
    expect(lowResolution({ a: frame(0, 0, 1, 1) }, [{ id: "a", width: 299, height: 299 }], px)).toEqual({ a: 299 });
  });
});
