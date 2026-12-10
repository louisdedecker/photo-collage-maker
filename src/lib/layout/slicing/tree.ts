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
