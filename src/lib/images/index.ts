/**
 * Image processing on the server (sharp, heic-convert):
 * thumbnails and HEIC conversion on import (Task 11), full-size export from the originals (Task 24).
 * No file access: bytes in, bytes out.
 */
import convertHeic from "heic-convert";
import sharp from "sharp";

/** Long side of a thumbnail, in pixels (M21). */
export const THUMBNAIL_SIZE = 800;

/** Formats a stored photo can have (M18): HEIC is stored as JPG. */
export type StoredFormat = "jpeg" | "png" | "webp";

const STORED_FORMATS: readonly string[] = ["jpeg", "png", "webp"] satisfies StoredFormat[];

export type PreparedPhoto = {
  /** What goes into `sources/`: the original bytes, or the JPG made from a HEIC. */
  source: Uint8Array;
  /** ~800 px on the long side, EXIF orientation applied, in `format`. */
  thumbnail: Uint8Array;
  /** Real size after EXIF orientation (M20, M21). */
  width: number;
  height: number;
};

/**
 * Width × height of a photo, read from its header only: nothing is decoded, so a small file that
 * would decode to a huge image costs nothing (M70). Works on HEIC too, before any conversion.
 * Returns null when the header can't be read.
 */
export async function readPixelCount(bytes: Uint8Array): Promise<number | null> {
  try {
    // No pixel limit here: sharp would throw on a huge header, and this read must tell it apart.
    const { width, height } = await sharp(bytes, { limitInputPixels: false }).metadata();
    return width && height ? width * height : null;
  } catch {
    return null;
  }
}

/**
 * Prepares one imported photo: HEIC → JPG quality 95 (M19), the original otherwise untouched,
 * a thumbnail with EXIF orientation applied, and the real size after orientation.
 * `format` is the format the thumbnail is written in (the stored name's extension).
 * `maxPixels`: sharp refuses to open a bigger photo (`limitInputPixels`), a second guard after the
 * header check of the import (M70); sharp's own default when missing.
 * Returns null when the bytes aren't a JPG, PNG, WebP or HEIC photo, or are over `maxPixels`.
 */
export async function preparePhoto(
  bytes: Uint8Array,
  options: { heic: boolean; format: StoredFormat; maxPixels?: number },
): Promise<PreparedPhoto | null> {
  const open = { ...(options.maxPixels !== undefined ? { limitInputPixels: options.maxPixels } : {}) };
  let source: Uint8Array = bytes;
  if (options.heic) {
    try {
      source = await convertHeic({ buffer: bytes, format: "JPEG", quality: 0.95 });
    } catch {
      return null;
    }
  }
  let width: number;
  let height: number;
  let thumbnail: Uint8Array;
  try {
    const metadata = await sharp(source, open).metadata();
    if (!STORED_FORMATS.includes(metadata.format)) return null;
    ({ width, height } = metadata.autoOrient);
    thumbnail = await sharp(source, open)
      .autoOrient()
      .resize({ width: THUMBNAIL_SIZE, height: THUMBNAIL_SIZE, fit: "inside", withoutEnlargement: true })
      .toFormat(options.format, options.format === "jpeg" ? { quality: 85 } : {})
      .toBuffer();
  } catch {
    return null;
  }
  return { source, thumbnail, width, height };
}

export { EXPORT_QUALITY, renderCollage, type CollagePiece, type PixelBox, type PixelRect } from "./collage";
