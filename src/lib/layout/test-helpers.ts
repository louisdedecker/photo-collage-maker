/** Shared helpers for the layout tests (not used by the app). */
import type { Frame, Frames, Photo } from "./types";

/** Common photo shapes, cycled: 3:2, 2:3, 4:3, 3:4, 1:1, 16:9. */
const SHAPES: Array<[number, number]> = [
  [3000, 2000],
  [2000, 3000],
  [4000, 3000],
  [3000, 4000],
  [2000, 2000],
  [1920, 1080],
];

export const mixedPhotos = (n: number): Photo[] =>
  Array.from({ length: n }, (_, i) => {
    const [width, height] = SHAPES[i % SHAPES.length];
    return { id: `IMG_${i}.jpg`, width, height };
  });

export const median = (values: number[]) => {
  const s = [...values].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

export const frame = (x: number, y: number, w: number, h: number): Frame => ({ x, y, w, h, cropX: 0.5, cropY: 0.5 });

/**
 * Points inside the canvas where four frames meet (a "+"), seen geometrically:
 * a frame corner with three other corners within `tolerance` (fraction of the
 * canvas height). A T-junction only brings two corners together.
 */
export function fourWayCrossings(frames: Frames, canvasRatio: number, tolerance = 0.005): number {
  const corners: Array<[number, number]> = [];
  for (const f of Object.values(frames)) {
    for (const x of [f.x, f.x + f.w]) for (const y of [f.y, f.y + f.h]) corners.push([x * canvasRatio, y]);
  }
  const edge = 1e-9;
  const interior = corners.filter(([x, y]) => x > edge && x < canvasRatio - edge && y > edge && y < 1 - edge);
  const crowded = interior.filter(
    ([x, y]) => interior.filter(([u, v]) => Math.abs(u - x) < tolerance && Math.abs(v - y) < tolerance).length >= 4,
  );
  return crowded.length / 4;
}

/** Total area of pairwise overlaps between frames (0 when they tile). */
export function overlapArea(frames: Frames): number {
  const list = Object.values(frames);
  let total = 0;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const p = list[i];
      const q = list[j];
      const w = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x);
      const h = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y);
      total += Math.max(0, w) * Math.max(0, h);
    }
  }
  return total;
}

/**
 * How well the frames follow the photos' order (rank correlation, −1 to 1):
 * the frames are read in rows, left to right, top to bottom, by frame centre,
 * with about as many rows as a grid of equal frames would have. 1 = `ids` read
 * exactly in this order, about 0 = no relation.
 */
export function readingCorrelation(frames: Frames, ids: readonly string[], canvasRatio: number): number {
  const n = ids.length;
  const rows = Math.max(1, Math.round(Math.sqrt(n / canvasRatio)));
  const key = (id: string) => {
    const f = frames[id];
    return Math.floor((f.y + f.h / 2) * rows) + f.x + f.w / 2;
  };
  const reading = [...ids].sort((a, b) => key(a) - key(b));
  const place = new Map(reading.map((id, i) => [id, i]));
  const d2 = ids.reduce((sum, id, i) => sum + (place.get(id)! - i) ** 2, 0);
  return 1 - (6 * d2) / (n * (n * n - 1));
}
