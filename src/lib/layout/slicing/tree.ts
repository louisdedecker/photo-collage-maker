import type { Ratios } from "../types";

export type Split = "side-by-side" | "stacked";

export type Leaf = { photo: string };
export type Branch = { split: Split; children: Tree[] };
/** Photos are the leaves; each branch glues its children side by side or stacked. */
export type Tree = Leaf | Branch;

export const isLeaf = (tree: Tree): tree is Leaf => "photo" in tree;

export function ratioOf(id: string, ratios: Ratios): number {
  const ratio = ratios.get(id);
  if (ratio === undefined) throw new Error(`Unknown photo in layout tree: ${id}`);
  return ratio;
}

/** Side by side = sum of the ratios; stacked = 1 ÷ sum of 1/ratio. Exact, no cropping. */
export function treeRatio(tree: Tree, ratios: Ratios): number {
  if (isLeaf(tree)) return ratioOf(tree.photo, ratios);
  const childRatios = tree.children.map((child) => treeRatio(child, ratios));
  return tree.split === "side-by-side"
    ? sum(childRatios)
    : 1 / sum(childRatios.map((r) => 1 / r));
}

const sum = (values: number[]) => values.reduce((total, v) => total + v, 0);

/** Photo ids in the tree, left to right / top to bottom. */
export function leafIds(tree: Tree, into: string[] = []): string[] {
  if (isLeaf(tree)) into.push(tree.photo);
  else for (const child of tree.children) leafIds(child, into);
  return into;
}

/** Where a node sits: the child indices from the root (empty = the root itself). */
export type Path = readonly number[];

/** The path to the photo's leaf, or null when the photo isn't in the tree. */
export function pathOf(tree: Tree, photo: string): number[] | null {
  if (isLeaf(tree)) return tree.photo === photo ? [] : null;
  for (let i = 0; i < tree.children.length; i++) {
    const rest = pathOf(tree.children[i], photo);
    if (rest) return [i, ...rest];
  }
  return null;
}

/** The node at `path`. */
export function subtreeAt(tree: Tree, path: Path): Tree {
  let node = tree;
  for (const i of path) {
    if (isLeaf(node)) throw new Error("Path runs past a leaf");
    node = node.children[i];
  }
  return node;
}

/** A new tree with the node at `path` replaced; the rest is shared, never mutated. */
export function replaceAt(tree: Tree, path: Path, subtree: Tree): Tree {
  if (path.length === 0) return subtree;
  if (isLeaf(tree)) throw new Error("Path runs past a leaf");
  const [i, ...rest] = path;
  const children = [...tree.children];
  children[i] = replaceAt(children[i], rest, subtree);
  return { split: tree.split, children };
}
