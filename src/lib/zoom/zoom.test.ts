import { describe, expect, it } from "vitest";
import { FIT, ZOOM_STEPS, canZoomIn, canZoomOut, zoomIn, zoomOut, zoomPercent } from ".";

describe("zoom levels (M43)", () => {
  it("starts at fit, which is 100%", () => {
    expect(FIT).toBe(1);
    expect(zoomPercent(FIT)).toBe(100);
  });

  it("steps in and out through the fixed levels", () => {
    expect(zoomIn(1)).toBe(1.5);
    expect(zoomIn(1.5)).toBe(2);
    expect(zoomOut(1)).toBe(0.75);
    expect(zoomOut(0.75)).toBe(0.5);
  });

  it("from a level between steps, goes to the next step in that direction", () => {
    expect(zoomIn(1.2)).toBe(1.5);
    expect(zoomOut(1.2)).toBe(1);
  });

  it("stops at the smallest and largest level", () => {
    const min = ZOOM_STEPS[0];
    const max = ZOOM_STEPS[ZOOM_STEPS.length - 1];
    expect(zoomOut(min)).toBe(min);
    expect(zoomIn(max)).toBe(max);
    expect(canZoomOut(min)).toBe(false);
    expect(canZoomIn(max)).toBe(false);
    expect(canZoomIn(1)).toBe(true);
    expect(canZoomOut(1)).toBe(true);
  });

  it("rounds the level to a whole percent", () => {
    expect(zoomPercent(0.25)).toBe(25);
    expect(zoomPercent(1 / 3)).toBe(33);
  });
});
