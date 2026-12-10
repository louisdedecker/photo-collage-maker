/** Throwaway helpers for the layout prototype page (Task 5). */
import { createRandom, isLeaf, type Layout, type Photo } from "@/lib/layout";
import { leafIds } from "@/lib/layout/tree";

/** The photo shapes the prototype mixes: portrait, square, landscape, panorama. */
export const SHAPES = [
  { width: 4000, height: 6000 }, // portrait 2:3
  { width: 3000, height: 4000 }, // portrait 3:4
  { width: 4000, height: 4000 }, // square
  { width: 4000, height: 3000 }, // landscape 4:3
  { width: 6000, height: 4000 }, // landscape 3:2
  { width: 9000, height: 3000 }, // panorama 3:1
] as const;

/** Panoramas are rarer than the other shapes, as in a real photo set. */
const SHAPE_WEIGHTS = [3, 3, 2, 3, 4, 1];

/** `count` photos with random shapes, always the same for the same seed. */
export function samplePhotos(count: number, seed: number): Photo[] {
  const rng = createRandom(seed);
  const total = SHAPE_WEIGHTS.reduce((a, b) => a + b, 0);
  return Array.from({ length: count }, (_, i) => {
    let pick = rng.next() * total;
    let shape = 0;
    while (pick >= SHAPE_WEIGHTS[shape]) pick -= SHAPE_WEIGHTS[shape++];
    return { id: `photo-${i + 1}`, ...SHAPES[shape] };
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

export type ShapeKind = "portrait" | "square" | "landscape" | "panorama";

/** Which kind of shape a photo ratio (width ÷ height) is. */
export function shapeKind(ratio: number): ShapeKind {
  if (ratio < 0.95) return "portrait";
  if (ratio <= 1.05) return "square";
  return ratio < 2 ? "landscape" : "panorama";
}
