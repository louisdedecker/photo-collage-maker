/**
 * Full-size export (spec M47, M48): the collage drawn from the originals with sharp.
 * No file access: bytes in, bytes out.
 */
import sharp, { type OverlayOptions } from "sharp";

/** JPG quality of an export (M48). */
export const EXPORT_QUALITY = 95;

/** A rectangle in pixels. */
export type PixelRect = { x: number; y: number; w: number; h: number };

/** Where a placed photo lands on the canvas, in whole pixels. */
export type PixelBox = { left: number; top: number; width: number; height: number };

export type CollagePiece = {
  /** The original's bytes (JPG, PNG or WebP), as stored. */
  source: Uint8Array;
  /** The part of the photo to draw, in pixels of the upright photo (EXIF orientation applied). May be fractional. */
  rect: PixelRect;
  /** Where it goes on the canvas. */
  box: PixelBox;
};

/** Rounds `[start, start + size)` to whole pixels inside `[0, limit)`, at least one pixel wide. */
function span(start: number, size: number, limit: number): [number, number] {
  const from = Math.min(Math.max(Math.round(start), 0), limit - 1);
  const to = Math.min(Math.max(Math.round(start + size), from + 1), limit);
  return [from, to - from];
}

async function drawPiece({ source, rect, box }: CollagePiece, maxPixels: number | undefined): Promise<OverlayOptions> {
  const open = maxPixels === undefined ? {} : { limitInputPixels: maxPixels };
  const { width, height } = (await sharp(source, open).metadata()).autoOrient;
  const [left, w] = span(rect.x, rect.w, width);
  const [top, h] = span(rect.y, rect.h, height);
  // autoOrient before extract: the rectangle is cut from the upright photo, without re-encoding it.
  const { data, info } = await sharp(source, open)
    .autoOrient()
    .extract({ left, top, width: w, height: h })
    .resize({ width: box.width, height: box.height, fit: "fill" })
    .removeAlpha()
    .toColourspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    input: data,
    raw: { width: info.width, height: info.height, channels: info.channels },
    left: box.left,
    top: box.top,
  };
}

/**
 * Draws the collage: each piece's source rectangle resized into its box, on a canvas of
 * `width` × `height` pixels, and returns it as a JPG (quality 95, sRGB, `dpi` written in the file).
 * Only the photos: no margin, border or gap beyond what the boxes leave.
 * `maxPixels`: sharp refuses to open a photo with more pixels (`limitInputPixels`) and this throws,
 * a second guard after the import's header check (M70); sharp's own default when missing.
 */
export async function renderCollage(
  canvas: { width: number; height: number; dpi: number },
  pieces: readonly CollagePiece[],
  options: { maxPixels?: number } = {},
): Promise<Uint8Array> {
  const overlays: OverlayOptions[] = [];
  for (const piece of pieces) overlays.push(await drawPiece(piece, options.maxPixels));
  const jpg = await sharp({
    create: { width: canvas.width, height: canvas.height, channels: 3, background: { r: 255, g: 255, b: 255 } },
    limitInputPixels: false,
  })
    .composite(overlays)
    .toColourspace("srgb")
    .withIccProfile("srgb")
    .withDensity(canvas.dpi)
    .jpeg({ quality: EXPORT_QUALITY })
    .toBuffer();
  return new Uint8Array(jpg);
}
