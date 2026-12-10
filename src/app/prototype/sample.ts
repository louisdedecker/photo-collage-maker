/** Throwaway helpers for the layout prototype page (Task 5). */
import { createRandom, type LayoutSystemId, type Photo } from "@/lib/layout";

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

/**
 * `count` photos with random shapes following the mix, always the same for the same seed.
 * Named like camera files, IMG_1.jpg … IMG_100.jpg (not zero-padded, so the natural
 * sort matters), in file-name order.
 */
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
    return { id: `IMG_${i + 1}.jpg`, width, height };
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

/**
 * Share of the seeds (0–1) whose layout was made by another system than `system`
 * (the pinwheel's fallback to slicing). `run` arranges for one seed and says which
 * system made the layout. Yields to the browser between seeds, so the page stays
 * responsive; null when aborted.
 */
export async function measureFallbackRate(
  system: LayoutSystemId,
  seeds: readonly number[],
  run: (seed: number) => LayoutSystemId,
  onProgress?: (done: number) => void,
  signal?: AbortSignal,
): Promise<number | null> {
  let fallbacks = 0;
  for (let i = 0; i < seeds.length; i++) {
    if (run(seeds[i]) !== system) fallbacks++;
    if (signal?.aborted) return null;
    onProgress?.(i + 1);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return seeds.length ? fallbacks / seeds.length : 0;
}

/** Which kind of shape a photo ratio (width ÷ height) is. */
export function shapeKind(ratio: number): ShapeKind {
  if (ratio <= 0.5) return "panoramaPortrait";
  if (ratio < 0.95) return "portrait";
  if (ratio <= 1.05) return "square";
  return ratio < 2 ? "landscape" : "panoramaLandscape";
}
