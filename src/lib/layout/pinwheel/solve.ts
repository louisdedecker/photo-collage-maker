/**
 * The pinwheel's geometry (docs/layout-algorithm.md §5): five interlocking blocks.
 *
 *  ┌───────────┬─────┐
 *  │     1     │     │
 *  ├─────┬─────┤  2  │
 *  │     │  5  │     │
 *  │  4  ├─────┴─────┤
 *  │     │     3     │
 *  └─────┴───────────┘
 *
 * Block 5's left, right, top and bottom are the four inner lines.
 */
import type { Rect } from "../types";

/** Block 5's sides, as fractions of the canvas (left / right of the width, top / bottom of the height). */
export type PinwheelLines = { left: number; right: number; top: number; bottom: number };

/**
 * The pinwheel whose five blocks have exactly these ratios (width ÷ height, in
 * block order 1–5): its own outer ratio and its inner lines. With height 1, the
 * five block ratios give two linear equations in block 5's top (c) and bottom (d);
 * the rest follows. Null when no pinwheel has these ratios (a block would get a
 * size of zero or less).
 */
export function solvePinwheel(blockRatios: readonly number[]): { ratio: number; lines: PinwheelLines } | null {
  const [r1, r2, r3, r4, r5] = blockRatios;
  // Right of block 5: a = r1·c. Left: b = r4·(1 − c). Width: W = a + r2·d.
  // Block 3: W − b = r3·(1 − d)  →  c(r1 + r4) + d(r2 + r3) = r3 + r4
  // Block 5: a − b = r5·(d − c)  →  c(r1 + r4 + r5) − d·r5 = r4
  const det = -(r1 + r4) * r5 - (r2 + r3) * (r1 + r4 + r5);
  const c = (-(r3 + r4) * r5 - (r2 + r3) * r4) / det;
  const d = ((r1 + r4) * r4 - (r1 + r4 + r5) * (r3 + r4)) / det;
  if (!(c > 0 && c < d && d < 1)) return null;
  const width = r1 * c + r2 * d;
  return { ratio: width, lines: { left: (r4 * (1 - c)) / width, right: (r1 * c) / width, top: c, bottom: d } };
}

/** The five blocks' rectangles (canvas fractions), in block order 1–5. */
export function blockRects({ left, right, top, bottom }: PinwheelLines): Rect[] {
  return [
    { x: 0, y: 0, w: right, h: top },
    { x: right, y: 0, w: 1 - right, h: bottom },
    { x: left, y: bottom, w: 1 - left, h: 1 - bottom },
    { x: 0, y: top, w: left, h: 1 - top },
    { x: left, y: top, w: right - left, h: bottom - top },
  ];
}
