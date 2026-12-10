/**
 * Low-resolution warning (spec M44): how many of the original's pixels each frame gets per inch
 * at export. Pure; kept out of `@/lib/size`'s index so the settings form doesn't bundle the layout engine.
 */
import { sourceRect, type Frame, type Frames, type Photo } from "@/lib/layout";
import { exportPixels, type Size, type Unit } from "./size";

export type ExportSize = Size & { unit: Unit; dpi: number };

/**
 * The photo's resolution in its frame at export: the original's pixels in its source rectangle ÷
 * the frame's width in inches (frame pixels ÷ DPI). The source rectangle has the frame's shape, so
 * the width alone gives it.
 */
export function effectiveDpi(photo: Pick<Photo, "width" | "height">, frame: Frame, size: ExportSize): number {
  const source = sourceRect(photo, frame, size.width / size.height);
  const frameInches = (frame.w * exportPixels(size).width) / size.dpi;
  return source.w / frameInches;
}

/**
 * The placed photos whose resolution at export is below the project DPI, with that resolution
 * rounded to whole dpi (for "Only 180 dpi at this size"). Exactly the DPI after rounding is fine.
 */
export function lowResolution(frames: Frames, photos: readonly Photo[], size: ExportSize): Record<string, number> {
  const low: Record<string, number> = {};
  for (const photo of photos) {
    const frame = frames[photo.id];
    if (!frame) continue;
    const dpi = Math.round(effectiveDpi(photo, frame, size));
    if (dpi < size.dpi) low[photo.id] = dpi;
  }
  return low;
}
