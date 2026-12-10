/**
 * Building blocks of the guided random search (docs/layout-algorithm.md §3):
 * a random starting tree and the small moves. Moves return a new tree and never
 * change the one they're given: unchanged subtrees are shared, never mutated.
 * Trees built here are binary.
 */
import type { Random } from "../random";
import { isLeaf, leafIds, type Split, type Tree } from "./tree";

const SPLITS: readonly Split[] = ["side-by-side", "stacked"];
const randomSplit = (rng: Random): Split => SPLITS[rng.int(2)];

/**
 * A balanced random start: shuffles the photos, then cuts the list near its middle,
 * recursively, gluing side by side when the block is wider than tall (stacked
 * otherwise), so blocks stay near square and areas near equal. `shapeRatio` is the
 * shape the tree should fill (the canvas ratio). With `keepOrder` the photos aren't
 * shuffled: they're laid out in the given order, from the top-left to the bottom-right.
 */
export function randomTree(photoIds: readonly string[], rng: Random, shapeRatio = 1, keepOrder = false): Tree {
  if (photoIds.length === 0) throw new Error("Cannot build a layout tree without photos");
  const ids = [...photoIds];
  for (let i = keepOrder ? 0 : ids.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  const build = (from: number, to: number, ratio: number): Tree => {
    const n = to - from;
    if (n === 1) return { photo: ids[from] };
    // Middle, give or take a quarter of the list.
    const spread = Math.floor(n / 4);
    const cut = from + Math.max(1, Math.min(n - 1, Math.floor(n / 2) - spread + rng.int(2 * spread + 1)));
    const share = (cut - from) / n;
    const split: Split = ratio >= 1 ? "side-by-side" : "stacked";
    const [first, second] =
      split === "side-by-side" ? [ratio * share, ratio * (1 - share)] : [ratio / share, ratio / (1 - share)];
    return { split, children: [build(from, cut, first), build(cut, to, second)] };
  };
  return build(0, ids.length, shapeRatio);
}

/** Rebuilds `node` with new children, or returns it as is when none changed. */
function withChildren(node: Tree & { split: Split; children: Tree[] }, children: Tree[], split = node.split): Tree {
  return split === node.split && children.every((c, i) => c === node.children[i]) ? node : { split, children };
}

/** Flips the direction of the `branchIndex`-th branch (preorder). */
export function flip(tree: Tree, branchIndex: number): Tree {
  let seen = -1;
  const visit = (node: Tree): Tree => {
    if (isLeaf(node) || seen >= branchIndex) return node;
    const flipped = ++seen === branchIndex;
    const split: Split = flipped ? (node.split === "side-by-side" ? "stacked" : "side-by-side") : node.split;
    return withChildren(node, node.children.map(visit), split);
  };
  return visit(tree);
}

/** Exchanges the places of two photos. */
export function swapPhotos(tree: Tree, a: string, b: string): Tree {
  const swap = (node: Tree): Tree => {
    if (!isLeaf(node)) return withChildren(node, node.children.map(swap));
    return node.photo === a ? { photo: b } : node.photo === b ? { photo: a } : node;
  };
  return swap(tree);
}

/** The tree without the photo (its sibling takes its parent's place); null when the photo was the whole tree. */
export function removePhoto(tree: Tree, photo: string): Tree | null {
  const without = (node: Tree): Tree | null => {
    if (isLeaf(node)) return node.photo === photo ? null : node;
    const [first, second] = node.children;
    const a = without(first);
    const b = without(second);
    if (a === null) return b;
    if (b === null) return a;
    return withChildren(node, [a, b]);
  };
  return without(tree);
}

/** Glues the photo next to the `targetIndex`-th node (preorder), `before` or `after` it. */
export function insertPhoto(tree: Tree, photo: string, targetIndex: number, split: Split, side: "before" | "after"): Tree {
  const leaf: Tree = { photo };
  let seen = -1;
  const insert = (node: Tree): Tree => {
    if (seen >= targetIndex) return node;
    const isTarget = ++seen === targetIndex;
    const copy: Tree = isLeaf(node) ? node : withChildren(node, node.children.map(insert));
    return isTarget ? { split, children: side === "before" ? [leaf, copy] : [copy, leaf] } : copy;
  };
  return insert(tree);
}

/**
 * Takes a photo out of the tree, then glues it next to the `targetIndex`-th node
 * (preorder, counted after taking it out).
 */
export function movePhoto(
  tree: Tree,
  photo: string,
  targetIndex: number,
  split: Split,
  side: "before" | "after",
): Tree {
  const rest = removePhoto(tree, photo);
  // unknown photo, or the photo is the whole tree
  if (rest === null || rest === tree) return tree;
  return insertPhoto(rest, photo, targetIndex, split, side);
}

/** One random small change: flip a branch, swap two photos or move a photo elsewhere. */
export function applyRandomMove(tree: Tree, rng: Random): Tree {
  const ids = leafIds(tree);
  const n = ids.length;
  if (n < 2) return tree;
  const kind = n < 3 ? rng.int(2) : rng.int(3);
  if (kind === 0) return flip(tree, rng.int(n - 1));
  if (kind === 1) {
    const i = rng.int(n);
    const j = (i + 1 + rng.int(n - 1)) % n;
    return swapPhotos(tree, ids[i], ids[j]);
  }
  // After taking one photo out, the tree has 2(n − 1) − 1 nodes.
  return movePhoto(tree, ids[rng.int(n)], rng.int(2 * n - 3), randomSplit(rng), rng.int(2) ? "after" : "before");
}
