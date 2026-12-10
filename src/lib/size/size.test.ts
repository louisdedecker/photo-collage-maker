import { describe, expect, it } from "vitest";
import { convertSize, exportPixels } from "./size";

describe("exportPixels (M7, M8)", () => {
  it("in cm: cm ÷ 2.54 × DPI, rounded", () => {
    expect(exportPixels({ width: 64, height: 48, unit: "cm", dpi: 300 })).toEqual({ width: 7559, height: 5669 });
    expect(exportPixels({ width: 2.54, height: 25.4, unit: "cm", dpi: 100 })).toEqual({ width: 100, height: 1000 });
  });

  it("in px: the size itself, rounded, whatever the DPI", () => {
    expect(exportPixels({ width: 4000, height: 3000, unit: "px", dpi: 72 })).toEqual({ width: 4000, height: 3000 });
    expect(exportPixels({ width: 1200.6, height: 800.2, unit: "px", dpi: 300 })).toEqual({ width: 1201, height: 800 });
  });
});

describe("convertSize: switching the unit keeps the export size (M7)", () => {
  it("cm → px gives the export pixels", () => {
    expect(convertSize({ width: 64, height: 48 }, "cm", "px", 300)).toEqual({ width: 7559, height: 5669 });
  });

  it("px → cm rounds to 2 decimals", () => {
    expect(convertSize({ width: 7559, height: 5669 }, "px", "cm", 300)).toEqual({ width: 64, height: 48 });
    expect(convertSize({ width: 1000, height: 500 }, "px", "cm", 300)).toEqual({ width: 8.47, height: 4.23 });
  });

  it("same unit: unchanged", () => {
    expect(convertSize({ width: 64.123, height: 48 }, "cm", "cm", 300)).toEqual({ width: 64.123, height: 48 });
  });
});
