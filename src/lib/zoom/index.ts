/**
 * Zoom of the work area (M43). A level is a factor of the fit size: 1 (100%) shows the whole
 * collage as large as it fits the work area, 2 (200%) twice that. Pure, no UI.
 */

/** The fit level: the whole collage fits the work area. */
export const FIT = 1;

/** The levels [−] and [+] step through, smallest first. */
export const ZOOM_STEPS: readonly number[] = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8];

/** The next larger step, or the largest one. */
export function zoomIn(level: number): number {
  return ZOOM_STEPS.find((step) => step > level) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1];
}

/** The next smaller step, or the smallest one. */
export function zoomOut(level: number): number {
  return ZOOM_STEPS.findLast((step) => step < level) ?? ZOOM_STEPS[0];
}

export const canZoomIn = (level: number) => level < ZOOM_STEPS[ZOOM_STEPS.length - 1];
export const canZoomOut = (level: number) => level > ZOOM_STEPS[0];

/** The level as a whole percent, for the zoom label. */
export const zoomPercent = (level: number) => Math.round(level * 100);
