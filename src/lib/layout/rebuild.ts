/**
 * Swap, add, remove and replace (spec M36–M38, M28, M23c; docs/layout-algorithm.md §6): a local
 * rebuild by the system that made the layout (`layout.system`), not the project's
 * current setting (M55).
 */
import { getLayoutSystem } from "./registry";
import type { LayoutChange, RebuildResult } from "./system";
import type { Layout, Photo } from "./types";

export type RebuildContext = {
  /** Every photo of the layout after the change: with an add, the added photos included; with a remove, without the removed one. */
  photos: readonly Photo[];
  canvasRatio: number;
  /** The search's seed: the same seed gives the same result. */
  seed: number;
};

const rebuild = (layout: Layout, change: LayoutChange, { photos, canvasRatio, seed }: RebuildContext) =>
  getLayoutSystem(layout.system).rebuild(layout, change, photos, canvasRatio, seed);

/** Each photo takes the other's place and keeps it; only the area around them is rebuilt. */
export const swapPhotos = (layout: Layout, a: string, b: string, context: RebuildContext): RebuildResult =>
  rebuild(layout, { kind: "swap", a, b }, context);

/** Places the photos where they fit best; the rest of the collage stays put. */
export const addPhotos = (layout: Layout, photos: readonly Photo[], context: RebuildContext): RebuildResult =>
  rebuild(layout, { kind: "add", photos }, context);

/** Takes the photo out and fills its space from its neighbours. Throws for a layout's last photo. */
export const removePhoto = (layout: Layout, id: string, context: RebuildContext): RebuildResult =>
  rebuild(layout, { kind: "remove", id }, context);

/**
 * An overwritten photo (M23c): `previous` is the photo before (id and old size), `context.photos`
 * holds its new size. It keeps its place and its crop goes back to centred; with new proportions
 * its group is rebuilt around it, pinned, widening if needed (M37); same proportions: frame unchanged.
 */
export const replacePhoto = (layout: Layout, previous: Photo, context: RebuildContext): RebuildResult =>
  rebuild(layout, { kind: "replace", previous }, context);
