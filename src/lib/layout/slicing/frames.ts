import { ratioOf } from "./tree";
import { addFrame, emptyPacked, unpack, type PackedFrames } from "../packed";
import type { Frame, Ratios, Rect } from "../types";
import { isLeaf, type Tree } from "./tree";

const FULL_CANVAS: Rect = { x: 0, y: 0, w: 1, h: 1 };

/**
 * Lays the tree out in `rect` (fractions of the canvas, whole canvas by default).
 * Each branch shares its rectangle by its children's ratios, so the frames always
 * fill the rectangle exactly; if the tree's ratio differs from the rectangle's,
 * every frame is squeezed by the same factor (the "little cropping"). Crops are centred.
 */
export function computeFrames(tree: Tree, ratios: Ratios, rect: Rect = FULL_CANVAS): Record<string, Frame> {
  const packed = emptyPacked(ratios.size);
  packTree(tree, ratios, rect, packed);
  return unpack(packed);
}

/** Same as computeFrames, adding the frames to `into` (the search's fast path). */
export function packTree(tree: Tree, ratios: Ratios, rect: Rect, into: PackedFrames): void {
  // Each block's ratio, by preorder index, computed once (placing visits in the same order).
  const blockRatios: number[] = [];
  const ratioOfBlock = (node: Tree): number => {
    const index = blockRatios.length;
    blockRatios.push(0);
    let r = 0;
    if (isLeaf(node)) r = ratioOf(node.photo, ratios);
    else if (node.split === "side-by-side") for (const child of node.children) r += ratioOfBlock(child);
    else {
      for (const child of node.children) r += 1 / ratioOfBlock(child);
      r = 1 / r;
    }
    blockRatios[index] = r;
    return r;
  };
  ratioOfBlock(tree);

  let visit = 0;
  const place = (node: Tree, x: number, y: number, w: number, h: number): void => {
    const index = visit++;
    if (isLeaf(node)) {
      addFrame(into, node.photo, x, y, w, h);
      return;
    }
    // Side by side: widths ∝ ratio, so a child's share = its ratio ÷ the block's.
    // Stacked: heights ∝ 1/ratio, so a child's share = the block's ratio ÷ its own.
    const horizontal = node.split === "side-by-side";
    const ratio = blockRatios[index];
    const last = node.children.length - 1;
    let start = 0;
    node.children.forEach((child, i) => {
      const childRatio = blockRatios[visit];
      // The last child ends exactly on the edge, so no rounding gap is left.
      const end = i === last ? 1 : start + (horizontal ? childRatio / ratio : ratio / childRatio);
      if (horizontal) place(child, x + start * w, y, (end - start) * w, h);
      else place(child, x, y + start * h, w, (end - start) * h);
      start = end;
    });
  };
  place(tree, rect.x, rect.y, rect.w, rect.h);
}
