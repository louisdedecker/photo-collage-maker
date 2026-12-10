/** Layout types. Shapes match `layout.json`, see docs/layout-algorithm.md §7. */

/** A photo as the layout sees it: its real size after EXIF orientation. */
export type Photo = { id: string; width: number; height: number };

export type Split = "side-by-side" | "stacked";

export type Leaf = { photo: string };
export type Branch = { split: Split; children: Tree[] };
/** Photos are the leaves; each branch glues its children side by side or stacked. */
export type Tree = Leaf | Branch;

/**
 * Where a photo sits, as fractions of the canvas (0–1), plus where the visible
 * window sits inside the photo: cropX / cropY 0 = left / top edge, 0.5 = centred, 1 = right / bottom.
 */
export type Frame = { x: number; y: number; w: number; h: number; cropX: number; cropY: number };

/** A rectangle as fractions of the canvas. */
export type Rect = { x: number; y: number; w: number; h: number };

export type Layout = { tree: Tree; frames: Record<string, Frame> };

/** Photo ratio (width ÷ height) by photo id. */
export type Ratios = ReadonlyMap<string, number>;

export const isLeaf = (tree: Tree): tree is Leaf => "photo" in tree;
