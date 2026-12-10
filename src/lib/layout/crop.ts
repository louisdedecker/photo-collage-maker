import type { Frame, Photo } from "./types";

/**
 * A photo cropped above this share gets the over-crop badge "Cropped 18%" (M39). Separate from the
 * layout's own ~10% target (`OVER_CROP`), which the search and the local rebuild aim for.
 */
export const OVER_CROP_WARNING = 0.15;

/** The frame's real shape (width ÷ height) on a canvas of `canvasRatio`. */
export function frameRatio(frame: Pick<Frame, "w" | "h">, canvasRatio: number): number {
  return (frame.w * canvasRatio) / frame.h;
}

/** Share of the photo (0–1) cut away so it fills a frame of the given ratio. */
export function cropPercent(photoRatio: number, frameRatio: number): number {
  return 1 - Math.min(photoRatio / frameRatio, frameRatio / photoRatio);
}

/** Crop share per photo id, for every photo that has a frame. */
export function cropPercents(
  frames: Record<string, Frame>,
  photos: readonly Photo[],
  canvasRatio: number,
): Record<string, number> {
  const crops: Record<string, number> = {};
  for (const photo of photos) {
    const frame = frames[photo.id];
    if (frame) crops[photo.id] = cropPercent(photo.width / photo.height, frameRatio(frame, canvasRatio));
  }
  return crops;
}

export const clampCrop = (value: number) => Math.min(1, Math.max(0, value));

export type SourceRect = { x: number; y: number; w: number; h: number };

/**
 * The part of the photo (in its pixels) to draw in the frame. The largest window
 * with the frame's shape, placed by cropX / cropY, clamped so it stays inside the
 * photo and the frame is always fully covered. Used by the preview, crop mode and export.
 */
export function sourceRect(
  photo: Pick<Photo, "width" | "height">,
  frame: Frame,
  canvasRatio: number,
): SourceRect {
  const target = frameRatio(frame, canvasRatio);
  const photoRatio = photo.width / photo.height;
  const w = photoRatio > target ? photo.height * target : photo.width;
  const h = photoRatio > target ? photo.height : photo.width / target;
  return {
    x: clampCrop(frame.cropX) * (photo.width - w),
    y: clampCrop(frame.cropY) * (photo.height - h),
    w,
    h,
  };
}

/** Where to draw the whole photo, as fractions of its frame (left / width of the frame's width, top / height of its height). */
export type ImageBox = { left: number; top: number; width: number; height: number };

/**
 * The photo's box relative to its frame, so that the frame (overflow hidden) shows exactly
 * `sourceRect`. Works with any copy of the photo (thumbnail or original), since it's in fractions.
 */
export function imageBox(photo: Pick<Photo, "width" | "height">, frame: Frame, canvasRatio: number): ImageBox {
  const source = sourceRect(photo, frame, canvasRatio);
  return {
    left: source.x === 0 ? 0 : -source.x / source.w,
    top: source.y === 0 ? 0 : -source.y / source.h,
    width: photo.width / source.w,
    height: photo.height / source.h,
  };
}
