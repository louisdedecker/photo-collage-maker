/** Throwaway helpers for the layout prototype page (Task 5). */
import { createRandom, isLeaf, type Layout, type Photo } from "@/lib/layout";
import { leafIds } from "@/lib/layout/tree";

export const SHAPE_KINDS = ["portrait", "square", "landscape", "panoramaPortrait", "panoramaLandscape"] as const;
export type ShapeKind = (typeof SHAPE_KINDS)[number];

/** How often each kind of shape comes up, as relative weights. Kinds left out (or 0) don't. */
export type ShapeMix = Partial<Record<ShapeKind, number>>;

/** Panoramas are rarer, as in a real photo set. */
export const DEFAULT_MIX: Record<ShapeKind, number> = {
  portrait: 6,
  square: 2,
  landscape: 7,
  panoramaPortrait: 1,
  panoramaLandscape: 1,
};

/** The photo shapes the prototype uses; a kind's weight is split evenly over its shapes. */
export const SHAPES: readonly { kind: ShapeKind; width: number; height: number }[] = [
  { kind: "portrait", width: 4000, height: 6000 }, // 2:3
  { kind: "portrait", width: 3000, height: 4000 }, // 3:4
  { kind: "square", width: 4000, height: 4000 },
  { kind: "landscape", width: 4000, height: 3000 }, // 4:3
  { kind: "landscape", width: 6000, height: 4000 }, // 3:2
  { kind: "panoramaPortrait", width: 3000, height: 9000 }, // 1:3
  { kind: "panoramaLandscape", width: 9000, height: 3000 }, // 3:1
];

/** Each kind's share (0–1) of the photos for a mix. */
export function mixShares(mix: ShapeMix): ShapeMix {
  const total = SHAPE_KINDS.reduce((sum, kind) => sum + (mix[kind] ?? 0), 0);
  const shares: ShapeMix = {};
  for (const kind of SHAPE_KINDS) if (mix[kind]) shares[kind] = mix[kind] / total;
  return shares;
}

/** `count` photos with random shapes following the mix, always the same for the same seed. */
export function samplePhotos(count: number, seed: number, mix: ShapeMix = DEFAULT_MIX): Photo[] {
  const shapes = SHAPES.flatMap((shape) => {
    const kindWeight = mix[shape.kind] ?? 0;
    const sameKind = SHAPES.filter((s) => s.kind === shape.kind).length;
    return kindWeight > 0 ? [{ ...shape, weight: kindWeight / sameKind }] : [];
  });
  if (shapes.length === 0) return [];
  const rng = createRandom(seed);
  const total = shapes.reduce((sum, s) => sum + s.weight, 0);
  return Array.from({ length: count }, (_, i) => {
    let pick = rng.next() * total;
    let index = 0;
    while (index < shapes.length - 1 && pick >= shapes[index].weight) pick -= shapes[index++].weight;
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
