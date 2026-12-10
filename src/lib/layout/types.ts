/** Layout types shared by every layout system. Shapes match `layout.json`, see docs/layout-algorithm.md §7, §9. */

/** A photo as the layout sees it: its real size after EXIF orientation. */
export type Photo = { id: string; width: number; height: number };

/**
 * Where a photo sits, as fractions of the canvas (0–1), plus where the visible
 * window sits inside the photo: cropX / cropY 0 = left / top edge, 0.5 = centred, 1 = right / bottom.
 */
export type Frame = { x: number; y: number; w: number; h: number; cropX: number; cropY: number };

export type Frames = Record<string, Frame>;

/** A rectangle as fractions of the canvas. */
export type Rect = { x: number; y: number; w: number; h: number };

/** Photo ratio (width ÷ height) by photo id. */
export type Ratios = ReadonlyMap<string, number>;

export type LayoutSystemId = "slicing" | "pinwheel";

/**
 * A layout: the system that made it, the frames, and the system's own data.
 * Only the system that made the layout reads `data`.
 */
export type Layout<Data = unknown> = { system: LayoutSystemId; frames: Frames; data: Data };

export function photoRatios(photos: readonly Photo[]): Ratios {
  return new Map(photos.map((p) => [p.id, p.width / p.height]));
}
