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
