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
 * Prepares one imported photo: HEIC → JPG quality 95 (M19), the original otherwise untouched,
 * a thumbnail with EXIF orientation applied, and the real size after orientation.
 * `format` is the format the thumbnail is written in (the stored name's extension).
 * Returns null when the bytes aren't a JPG, PNG, WebP or HEIC photo.
 */
export async function preparePhoto(
  bytes: Uint8Array,
  options: { heic: boolean; format: StoredFormat },
): Promise<PreparedPhoto | null> {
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
  try {
    const metadata = await sharp(source).metadata();
    if (!STORED_FORMATS.includes(metadata.format)) return null;
    ({ width, height } = metadata.autoOrient);
  } catch {
    return null;
  }
  const thumbnail = await sharp(source)
    .autoOrient()
    .resize({ width: THUMBNAIL_SIZE, height: THUMBNAIL_SIZE, fit: "inside", withoutEnlargement: true })
    .toFormat(options.format, options.format === "jpeg" ? { quality: 85 } : {})
    .toBuffer();
  return { source, thumbnail, width, height };
}

export { EXPORT_QUALITY, renderCollage, type CollagePiece, type PixelBox, type PixelRect } from "./collage";
