/**
 * What the collage draws (M42): each placed photo's frame and where its thumbnail sits in it,
 * plus its crop share when it's over-cropped (M39). Computed on the server, so the client
 * doesn't bundle the layout engine.
 */
import { OVER_CROP, cropPercent, frameRatio, imageBox, type Layout, type Photo } from "@/lib/layout";
import type { Tile } from "./collage";

export function collageTiles(layout: Layout, photos: readonly Photo[], ratio: number): Tile[] {
  return photos.flatMap((photo) => {
    const frame = layout.frames[photo.id];
    if (!frame) return [];
    const { x, y, w, h } = frame;
    const crop = cropPercent(photo.width / photo.height, frameRatio(frame, ratio));
    const tile: Tile = { id: photo.id, x, y, w, h, image: imageBox(photo, frame, ratio) };
    return [crop > OVER_CROP ? { ...tile, overCrop: crop } : tile];
  });
}
