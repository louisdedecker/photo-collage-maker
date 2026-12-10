/** Throwaway helpers for the layout prototype page (Task 5). */
import { createRandom, isLeaf, type Layout, type Photo } from "@/lib/layout";
import { leafIds } from "@/lib/layout/tree";

export const SHAPE_KINDS = ["portrait", "square", "landscape", "panoramaPortrait", "panoramaLandscape"] as const;
export type ShapeKind = (typeof SHAPE_KINDS)[number];

/** The photo shapes the prototype mixes. `weight`: panoramas are rarer, as in a real photo set. */
export const SHAPES: readonly { kind: ShapeKind; width: number; height: number; weight: number }[] = [
  { kind: "portrait", width: 4000, height: 6000, weight: 3 }, // 2:3
  { kind: "portrait", width: 3000, height: 4000, weight: 3 }, // 3:4
  { kind: "square", width: 4000, height: 4000, weight: 2 },
  { kind: "landscape", width: 4000, height: 3000, weight: 3 }, // 4:3
  { kind: "landscape", width: 6000, height: 4000, weight: 4 }, // 3:2
  { kind: "panoramaPortrait", width: 3000, height: 9000, weight: 1 }, // 1:3
  { kind: "panoramaLandscape", width: 9000, height: 3000, weight: 1 }, // 3:1
];

/** `count` photos with random shapes of the chosen kinds, always the same for the same seed. */
export function samplePhotos(count: number, seed: number, kinds: readonly ShapeKind[] = SHAPE_KINDS): Photo[] {
  const shapes = SHAPES.filter((s) => kinds.includes(s.kind));
  if (shapes.length === 0) return [];
  const rng = createRandom(seed);
  const total = shapes.reduce((sum, s) => sum + s.weight, 0);
  return Array.from({ length: count }, (_, i) => {
    let pick = rng.next() * total;
    let index = 0;
    while (pick >= shapes[index].weight) pick -= shapes[index++].weight;
    const { width, height } = shapes[index];
    return { id: `photo-${i + 1}`, width, height };
  });
}

/** Max and median of the crop shares (0–1). */
export function cropSummary(crops: Record<string, number>): { max: number; median: number } {
  const values = Object.values(crops).sort((a, b) => a - b);
  if (values.length === 0) return { max: 0, median: 0 };
  const mid = values.length >> 1;
  const median = values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2;
  return { max: values[values.length - 1], median };
}

/** A line on the canvas, in canvas fractions. */
export type Line = { x1: number; y1: number; x2: number; y2: number };

/**
 * The cuts made by the tree's root: they run across the whole canvas
 * (docs/layout-algorithm.md §5), shown to judge whether they are visible.
 */
export function firstCuts({ tree, frames }: Layout): Line[] {
  if (isLeaf(tree)) return [];
  const sideBySide = tree.split === "side-by-side";
  return tree.children.slice(0, -1).map((child) => {
    let end = 0;
    for (const id of leafIds(child)) {
      const f = frames[id];
      end = Math.max(end, sideBySide ? f.x + f.w : f.y + f.h);
    }
    return sideBySide ? { x1: end, y1: 0, x2: end, y2: 1 } : { x1: 0, y1: end, x2: 1, y2: end };
  });
}

/** Which kind of shape a photo ratio (width ÷ height) is. */
export function shapeKind(ratio: number): ShapeKind {
  if (ratio <= 0.5) return "panoramaPortrait";
  if (ratio < 0.95) return "portrait";
  if (ratio <= 1.05) return "square";
  return ratio < 2 ? "landscape" : "panoramaLandscape";
}
