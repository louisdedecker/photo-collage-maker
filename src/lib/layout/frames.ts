import { treeRatio } from "./tree";
import { isLeaf, type Frame, type Ratios, type Rect, type Tree } from "./types";

const FULL_CANVAS: Rect = { x: 0, y: 0, w: 1, h: 1 };

/**
 * Lays the tree out in `rect` (fractions of the canvas, whole canvas by default).
 * Each branch shares its rectangle by its children's ratios, so the frames always
 * fill the rectangle exactly; if the tree's ratio differs from the rectangle's,
 * every frame is squeezed by the same factor (the "little cropping"). Crops are centred.
 */
export function computeFrames(tree: Tree, ratios: Ratios, rect: Rect = FULL_CANVAS): Record<string, Frame> {
  const frames: Record<string, Frame> = {};
  place(tree, ratios, rect, frames);
  return frames;
}

function place(tree: Tree, ratios: Ratios, rect: Rect, frames: Record<string, Frame>): void {
  if (isLeaf(tree)) {
    frames[tree.photo] = { ...rect, cropX: 0.5, cropY: 0.5 };
    return;
  }
  // Side by side: widths ∝ ratio. Stacked: heights ∝ 1/ratio.
  const shares = tree.children.map((child) => {
    const r = treeRatio(child, ratios);
    return tree.split === "side-by-side" ? r : 1 / r;
  });
  const total = shares.reduce((a, b) => a + b, 0);
  let offset = 0;
  tree.children.forEach((child, i) => {
    const start = offset / total;
    offset += shares[i];
    // The last child ends exactly on the edge, so no rounding gap is left.
    const end = i === tree.children.length - 1 ? 1 : offset / total;
    const childRect =
      tree.split === "side-by-side"
        ? { x: rect.x + start * rect.w, y: rect.y, w: (end - start) * rect.w, h: rect.h }
        : { x: rect.x, y: rect.y + start * rect.h, w: rect.w, h: (end - start) * rect.h };
    place(child, ratios, childRect, frames);
  });
}
