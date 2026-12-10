import { describe, expect, it } from "vitest";
import { photoRatios, type Photo } from "../types";
import { treeRatio, type Tree } from "./tree";

const photos: Photo[] = [
  { id: "portrait", width: 2000, height: 3000 },
  { id: "portrait2", width: 2000, height: 3000 },
  { id: "landscape", width: 3000, height: 2000 },
  { id: "landscape2", width: 3000, height: 2000 },
  { id: "square", width: 1000, height: 1000 },
];
const ratios = photoRatios(photos);

describe("treeRatio", () => {
  it("a single photo has its own ratio (width ÷ height)", () => {
    expect(treeRatio({ photo: "landscape" }, ratios)).toBeCloseTo(1.5);
  });

  it("side by side adds the ratios: two 2:3 portraits make exactly 4:3", () => {
    const tree: Tree = { split: "side-by-side", children: [{ photo: "portrait" }, { photo: "portrait2" }] };
    expect(treeRatio(tree, ratios)).toBeCloseTo(4 / 3);
  });

  it("stacked is 1 ÷ the sum of 1/ratio: two 3:2 landscapes make 0.75", () => {
    const tree: Tree = { split: "stacked", children: [{ photo: "landscape" }, { photo: "landscape2" }] };
    expect(treeRatio(tree, ratios)).toBeCloseTo(0.75);
  });

  it("nested branches combine recursively", () => {
    // square beside (two stacked landscapes = 0.75) → 1 + 0.75
    const tree: Tree = {
      split: "side-by-side",
      children: [
        { photo: "square" },
        { split: "stacked", children: [{ photo: "landscape" }, { photo: "landscape2" }] },
      ],
    };
    expect(treeRatio(tree, ratios)).toBeCloseTo(1.75);
  });

  it("throws on a photo id it doesn't know", () => {
    expect(() => treeRatio({ photo: "missing" }, ratios)).toThrow(/missing/);
  });
});
