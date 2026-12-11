/**
 * Export size limits (spec M68, M69, §2 Protected server): checked by the settings form, the
 * server actions and the export, so nothing typed can make the export run the server out of memory.
 * Pure: the megapixel limit comes from the caller (`MAX_EXPORT_MP` in `src/lib/config.ts`).
 */
import { exportPixels, type Size, type Unit } from "./size";

/** DPI is a whole number in this range, fixed in the app (M69). */
export const DPI_MIN = 72;
export const DPI_MAX = 300;

/** The most pixels a JPG can have on one side (M68). */
export const MAX_SIDE_PX = 65_000;

/** Which limit a size breaks, with the export pixels for the message. */
export type SizeProblem =
  | { rule: "dpi" }
  | { rule: "side"; width: number; height: number }
  | { rule: "megapixels"; width: number; height: number; megapixels: number };

/**
 * The first limit the export size breaks, or null when it fits: DPI outside 72–300 or not whole,
 * a side over 65,000 px, or more than `maxExportMp` megapixels. Counted on export pixels (M8),
 * so px and cm give the same verdict.
 */
export function sizeProblem(settings: Size & { unit: Unit; dpi: number }, maxExportMp: number): SizeProblem | null {
  const { dpi } = settings;
  if (!Number.isInteger(dpi) || dpi < DPI_MIN || dpi > DPI_MAX) return { rule: "dpi" };
  const { width, height } = exportPixels(settings);
  if (width > MAX_SIDE_PX || height > MAX_SIDE_PX) return { rule: "side", width, height };
  const pixels = width * height;
  if (pixels > maxExportMp * 1e6) return { rule: "megapixels", width, height, megapixels: pixels / 1e6 };
  return null;
}
