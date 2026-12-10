import { isLeaf, type Photo, type Ratios, type Tree } from "./types";

export function photoRatios(photos: readonly Photo[]): Ratios {
  return new Map(photos.map((p) => [p.id, p.width / p.height]));
}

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
