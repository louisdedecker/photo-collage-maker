/**
 * What the collage draws (M42): each placed photo's frame and where its thumbnail sits in it,
 * plus its crop share when it's cropped above 15% (M39) and its DPI when it's below the project DPI
 * (`lowResolution`, M44). Computed on the server, so the client doesn't bundle the layout engine.
 */
import { OVER_CROP_WARNING, cropPercent, frameRatio, imageBox, type Layout, type Photo } from "@/lib/layout";
import type { Tile } from "./collage";

export function collageTiles(
  layout: Layout,
  photos: readonly Photo[],
  ratio: number,
  lowResolution: Readonly<Record<string, number>> = {},
): Tile[] {
  return photos.flatMap((photo) => {
    const frame = layout.frames[photo.id];
    if (!frame) return [];
    const { x, y, w, h } = frame;
    const crop = cropPercent(photo.width / photo.height, frameRatio(frame, ratio));
    const lowDpi = lowResolution[photo.id];
    const tile: Tile = {
      id: photo.id,
      x,
      y,
      w,
      h,
      image: imageBox(photo, frame, ratio),
      ...(crop > OVER_CROP_WARNING ? { overCrop: crop } : {}),
      ...(lowDpi !== undefined ? { lowDpi } : {}),
    };
    return [tile];
  });
}
