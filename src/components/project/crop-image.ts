/**
 * Crop mode (M40, M41): the whole photo dragged inside its frame. Works on the thumbnail's box
 * relative to its frame (`TileImage`, fractions of the frame), so the client needs neither the
 * layout engine nor the photo's size.
 */
import type { TileImage } from "./collage";

/** Below this, a side has nothing cropped (rounding of the frame ratios). */
const EPSILON = 1e-9;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Where the photo's edge may go along one side: from `1 - size` (far edge) to 0 (near edge). */
const slide = (start: number, size: number, delta: number) =>
  size - 1 <= EPSILON ? start : clamp(start + delta, 1 - size, 0);

/**
 * The photo moved by a drag of `dx` frame widths and `dy` frame heights, clamped so the frame
 * stays fully covered: no gap on any side.
 */
export function dragImage(image: TileImage, dx: number, dy: number): TileImage {
  return { ...image, left: slide(image.left, image.width, dx), top: slide(image.top, image.height, dy) };
}

/** One side's crop position: 0 = near edge, 1 = far edge; centred when nothing is cropped there. */
const position = (start: number, size: number) => (size - 1 <= EPSILON ? 0.5 : clamp(-start / (size - 1), 0, 1));

/** cropX / cropY of the photo's box, as saved in `layout.json` (0.5 = centred). */
export function cropOf(image: TileImage): { cropX: number; cropY: number } {
  return { cropX: position(image.left, image.width), cropY: position(image.top, image.height) };
}
