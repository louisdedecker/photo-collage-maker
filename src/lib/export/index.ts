/**
 * Export (spec M47–M49, §2 Preview = export, §2 Originals untouched): the project's layout drawn
 * from the originals at the full pixel size of the settings, saved in `exports/`. Server only:
 * reads and writes through storage. Uses the same frames and source rectangles as the preview.
 */
import { canvasRatio } from "@/lib/arrange";
import { renderCollage, type CollagePiece, type PixelBox } from "@/lib/images";
import { photoPixelLimit } from "@/lib/import";
import { sourceRect, type Frame, type Layout } from "@/lib/layout";
import { exportPixels, sizeProblem, type Size } from "@/lib/size";
import { enoughDiskSpace, type Settings, type Storage } from "@/lib/storage";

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

export type ExportProblem = "no-layout" | "too-big" | "project-full" | "disk-full";

export type ExportResult = { ok: true; file: string } | { ok: false; reason: ExportProblem };

type Limits = { maxExportMp?: number; maxPhotoMp?: number; minFreeDiskMb?: number; maxProjectMb?: number };

type ExportOptions = Limits & {
  /** Hosted mode (M94): once the new export is saved, the project's earlier exports are deleted. */
  latestOnly?: boolean;
};

const BYTES_PER_MB = 1_000_000;

/** Counted per canvas pixel when checking the disk (M75): a quality-95 JPG of photos takes less. */
const EXPORT_BYTES_PER_PIXEL = 1;

/** About how many bytes the export of a canvas this size writes, at most (M75). */
export function exportWriteBytes(canvas: Size): number {
  return canvas.width * canvas.height * EXPORT_BYTES_PER_PIXEL;
}

/**
 * No layout (M52), size or DPI over the limits (M68, M69), the project's photos and exports already
 * at `maxProjectMb` (M76), or too little disk space left after the file is written (`minFreeDiskMb`,
 * M75). The project folder and the disk are read only when the rest is fine.
 */
async function problemOf(
  storage: Storage,
  project: string,
  settings: Settings,
  layout: Layout | null,
  limits: Limits,
): Promise<ExportProblem | null> {
  if (!layout) return "no-layout";
  if (sizeProblem(settings, limits.maxExportMp ?? Infinity)) return "too-big";
  if (limits.maxProjectMb !== undefined && (await storage.projectSize(project)).bytes >= limits.maxProjectMb * BYTES_PER_MB) {
    return "project-full";
  }
  if (
    limits.minFreeDiskMb !== undefined &&
    !enoughDiskSpace(await storage.freeSpace(), exportWriteBytes(exportPixels(settings)), limits.minFreeDiskMb)
  ) {
    return "disk-full";
  }
  return null;
}

/**
 * Why the project can't be exported now (no layout M52, size or DPI over the limits M68, M69, project
 * full M76, too little disk space M75), or
 * null: checked before an export waits its turn (M72), so the answer comes at once. Writes nothing.
 * Throws `StorageError` `not-found` for an unknown project.
 */
export async function exportProblem(storage: Storage, project: string, limits: Limits = {}): Promise<ExportProblem | null> {
  const [settings, layout] = await Promise.all([storage.readSettings(project), storage.readLayout(project)]);
  return problemOf(storage, project, settings, layout, limits);
}

/**
 * Exports the project's collage: every placed photo's source rectangle, cut from its original
 * (EXIF orientation applied), resized to its frame's pixels, on a canvas at the settings' pixel
 * size; JPG quality 95, sRGB, with the DPI. Saved as `exports/exported_<date>_<time>.jpg` for
 * `now`; earlier exports are kept, or deleted once it's saved with `latestOnly` (hosted mode, M94). Returns the file name, `no-layout` (M52), or `too-big` when the
 * size or DPI breaks the limits (`maxExportMp`, none when missing; M68, M69), `project-full` when the
 * project's photos and exports already take `maxProjectMb` (none when missing; M76), or `disk-full` when the
 * file would leave less free disk space than `minFreeDiskMb` (none when missing; M75): nothing is
 * drawn then.
 * `maxPhotoMp`: sharp refuses to open an original with more pixels and this throws (M70, a second
 * guard: the import already skipped such photos); sharp's own default when missing.
 * Throws `StorageError` `not-found` for an unknown project.
 */
export async function exportProject(
  storage: Storage,
  project: string,
  now: Date = new Date(),
  options: ExportOptions = {},
): Promise<ExportResult> {
  const [settings, layout, photos] = await Promise.all([
    storage.readSettings(project),
    storage.readLayout(project),
    storage.readPhotos(project),
  ]);
  const problem = await problemOf(storage, project, settings, layout, options);
  if (problem || !layout) return { ok: false, reason: problem ?? "no-layout" };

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
  const file = await storage.saveExport(project, exportFileName(now), jpg);
  if (options.latestOnly) await storage.deleteExportsExcept(project, file);
  return { ok: true, file };
}
