import { describe, expect, it } from "vitest";
import { DPI_MAX, DPI_MIN, MAX_SIDE_PX, sizeProblem } from "./limits";

const puzzle = { width: 64, height: 48, unit: "cm", dpi: 300 } as const;

describe("sizeProblem (M68, M69)", () => {
  it("accepts the default puzzles at 300 dpi under 43 MP, in cm and in px", () => {
    expect(sizeProblem(puzzle, 43)).toBeNull();
    expect(sizeProblem({ ...puzzle, width: 48, height: 64 }, 43)).toBeNull();
    expect(sizeProblem({ width: 7559, height: 5669, unit: "px", dpi: 300 }, 43)).toBeNull();
  });

  it("refuses a DPI outside 72–300 or not whole", () => {
    expect([DPI_MIN, DPI_MAX]).toEqual([72, 300]);
    expect(sizeProblem({ ...puzzle, dpi: 72 }, 43)).toBeNull();
    expect(sizeProblem({ ...puzzle, dpi: 71 }, 43)).toEqual({ rule: "dpi" });
    expect(sizeProblem({ ...puzzle, dpi: 301 }, 43)).toEqual({ rule: "dpi" });
    expect(sizeProblem({ ...puzzle, dpi: 150.5 }, 43)).toEqual({ rule: "dpi" });
  });

  it("refuses an export over the megapixel limit, with its pixels and megapixels", () => {
    expect(sizeProblem({ width: 100, height: 70, unit: "cm", dpi: 300 }, 43)).toEqual({
      rule: "megapixels",
      width: 11811,
      height: 8268,
      megapixels: (11811 * 8268) / 1e6,
    });
  });

  it("counts the limit on exact pixels: at it passes, one pixel row over fails", () => {
    expect(sizeProblem({ width: 1000, height: 43_000, unit: "px", dpi: 300 }, 43)).toBeNull();
    expect(sizeProblem({ width: 1000, height: 43_001, unit: "px", dpi: 300 }, 43)?.rule).toBe("megapixels");
  });

  it("refuses a side over 65,000 px, even under the megapixel limit", () => {
    expect(MAX_SIDE_PX).toBe(65_000);
    expect(sizeProblem({ width: 65_000, height: 10, unit: "px", dpi: 300 }, 43)).toBeNull();
    expect(sizeProblem({ width: 65_001, height: 10, unit: "px", dpi: 300 }, 43)).toEqual({
      rule: "side",
      width: 65_001,
      height: 10,
    });
  });

  it("gives the same verdict in px and in cm for the same export", () => {
    const cm = { width: 100, height: 70, unit: "cm", dpi: 300 } as const;
    const px = { width: 11811, height: 8268, unit: "px", dpi: 300 } as const;
    expect(sizeProblem(px, 43)).toEqual(sizeProblem(cm, 43));
  });
});
