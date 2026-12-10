/**
 * Export size (spec M7, M8): width × height in px or cm, and the DPI.
 * Pure: no file access, so the settings form and the export can both use it.
 */

/** The units an export size can be given in (M7). */
export const UNITS = ["px", "cm"] as const;
export type Unit = (typeof UNITS)[number];

export const CM_PER_INCH = 2.54;

export type Size = { width: number; height: number };

/** The export size in pixels. In cm: cm ÷ 2.54 × DPI, rounded (M8). */
export function exportPixels({ width, height, unit, dpi }: Size & { unit: Unit; dpi: number }): Size {
  const perUnit = unit === "cm" ? dpi / CM_PER_INCH : 1;
  return { width: Math.round(width * perUnit), height: Math.round(height * perUnit) };
}

/** The same export size in another unit: whole pixels, or centimetres to 2 decimals. */
export function convertSize(size: Size, from: Unit, to: Unit, dpi: number): Size {
  if (from === to) return size;
  if (to === "px") return exportPixels({ ...size, unit: from, dpi });
  const toCm = (px: number) => Math.round((px / dpi) * CM_PER_INCH * 100) / 100;
  return { width: toCm(size.width), height: toCm(size.height) };
}

/**
 * How far apart two width ÷ height ratios may be and still count as the same canvas shape:
 * 0.5%, so rounding to whole pixels or 0.01 cm when the unit changes is not a ratio change.
 */
export const RATIO_TOLERANCE = 0.005;

/**
 * Whether two sizes have the same canvas shape (M14, M14b): a same-ratio size change (64 × 48 →
 * 32 × 24 cm), a DPI or unit change keeps the layout; any other size change is a ratio change.
 */
export function sameRatio(a: Size, b: Size): boolean {
  const ratioA = a.width / a.height;
  const ratioB = b.width / b.height;
  return Math.abs(ratioA - ratioB) <= RATIO_TOLERANCE * Math.min(ratioA, ratioB);
}
