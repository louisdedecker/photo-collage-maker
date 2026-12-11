/**
 * Export (spec M47–M49, §2 Preview = export, §2 Originals untouched): the project's layout drawn
 * from the originals at the full pixel size of the settings, saved in `exports/`. Server only:
 * reads and writes through storage. Uses the same frames and source rectangles as the preview.
 */
import { canvasRatio } from "@/lib/arrange";
import { renderCollage, type CollagePiece, type PixelBox } from "@/lib/images";
import { photoPixelLimit } from "@/lib/import";
import { sourceRect, type Frame } from "@/lib/layout";
import { exportPixels, sizeProblem, type Size } from "@/lib/size";
import type { Storage } from "@/lib/storage";

const pad = (n: number) => String(n).padStart(2, "0");

/** `exported_YYYY-MM-DD_HH-mm.jpg`, in local time (M49). */
export function exportFileName(date: Date): string {
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `exported_${day}_${pad(date.getHours())}-${pad(date.getMinutes())}.jpg`;
}

/**
 * A frame in whole canvas pixels. Each edge is rounded on its own, so frames that share an edge
 * as fractions share it in pixels too: no gap and no overlap (M48).
 */
export function framePixels(frame: Frame, canvas: Size): PixelBox {
  const left = Math.round(frame.x * canvas.width);
  const top = Math.round(frame.y * canvas.height);
  return {
    left,
    top,
    width: Math.round((frame.x + frame.w) * canvas.width) - left,
    height: Math.round((frame.y + frame.h) * canvas.height) - top,
  };
}

export type ExportResult = { ok: true; file: string } | { ok: false; reason: "no-layout" | "too-big" };

/**
 * Exports the project's collage: every placed photo's source rectangle, cut from its original
 * (EXIF orientation applied), resized to its frame's pixels, on a canvas at the settings' pixel
 * size; JPG quality 95, sRGB, with the DPI. Saved as `exports/exported_<date>_<time>.jpg` for
 * `now`; earlier exports are kept. Returns the file name, `no-layout` (M52), or `too-big` when the
 * size or DPI breaks the limits (`maxExportMp`, none when missing; M68, M69): nothing is drawn then.
 * `maxPhotoMp`: sharp refuses to open an original with more pixels and this throws (M70, a second
 * guard: the import already skipped such photos); sharp's own default when missing.
 * Throws `StorageError` `not-found` for an unknown project.
 */
export async function exportProject(
  storage: Storage,
  project: string,
  now: Date = new Date(),
  options: { maxExportMp?: number; maxPhotoMp?: number } = {},
): Promise<ExportResult> {
  const [settings, layout, photos] = await Promise.all([
    storage.readSettings(project),
    storage.readLayout(project),
    storage.readPhotos(project),
  ]);
  if (!layout) return { ok: false, reason: "no-layout" };
  if (sizeProblem(settings, options.maxExportMp ?? Infinity)) return { ok: false, reason: "too-big" };

  const canvas = exportPixels(settings);
  const ratio = canvasRatio(settings);
  const pieces: CollagePiece[] = [];
  for (const photo of photos) {
    const frame = layout.frames[photo.id];
    if (!frame) continue;
    pieces.push({
      source: await storage.readSource(project, photo.id),
      rect: sourceRect(photo, frame, ratio),
      box: framePixels(frame, canvas),
    });
  }
  const maxPixels = options.maxPhotoMp === undefined ? undefined : photoPixelLimit(options.maxPhotoMp);
  const jpg = await renderCollage({ ...canvas, dpi: settings.dpi }, pieces, { maxPixels });
  return { ok: true, file: await storage.saveExport(project, exportFileName(now), jpg) };
}
