/**
 * Photo import (spec M18–M24, M70, M75, M76): plans a drop on names, file sizes and header pixel counts, prepares each photo (HEIC → JPG, thumbnail,
 * size after EXIF orientation) and stores it through the storage layer. Server only.
 */
import { preparePhoto, readPixelCount } from "@/lib/images";
import { enoughDiskSpace, type Storage } from "@/lib/storage";
import { BYTES_PER_MB, photoPixelLimit, planImport, storedName, type PhotoKind } from "./plan";

export { photoPixelLimit, storedName } from "./plan";

/** One dropped file: its name (folders allowed, e.g. `holiday/IMG_1.jpg`) and its bytes. */
export type DroppedFile = { name: string; data: Uint8Array };

export type ImportResult =
  | {
      ok: true;
      /** Stored names written, in drop order (renamed ones included, M23b). */
      imported: string[];
      /** Files whose name is already in the project: not written (M23). Send again with `overwrite` to replace. */
      duplicates: { file: string; name: string }[];
      /** Files that aren't a JPG, PNG, WebP or HEIC photo (M18). */
      skipped: number;
      /** Photos over the size limit, not read (M18b); only there when some were. */
      tooBig?: TooBig;
      /** Photos over the pixel limit, read from their header and not decoded (M70); only there when some were. */
      tooManyPixels?: TooManyPixels;
    }
  /** The new photos don't fit under the limit: nothing was imported (M24). */
  | {
      ok: false;
      reason: "limit";
      limit: number;
      fit: number;
      photos: number;
      skipped: number;
      tooBig?: TooBig;
      tooManyPixels?: TooManyPixels;
    }
  /**
   * The drop would take the project over `MAX_PROJECT_MB` (M76): nothing was imported. `leftMb`
   * (rounded down, 0 when full) and `dropMb` (rounded up) are for the message.
   */
  | {
      ok: false;
      reason: "project-full";
      limitMb: number;
      leftMb: number;
      dropMb: number;
      skipped: number;
      tooBig?: TooBig;
      tooManyPixels?: TooManyPixels;
    }
  /** Writing the photos would leave less free disk space than `MIN_FREE_DISK_MB`: nothing was imported (M75). */
  | {
      ok: false;
      reason: "disk-full";
      skipped: number;
      tooBig?: TooBig;
      tooManyPixels?: TooManyPixels;
    };

/** Room counted for each photo's thumbnail (~800 px JPG) when checking the disk (M75). */
const THUMBNAIL_BYTES = 1_000_000;

/** A HEIC becomes a JPG at quality 95, bigger than the HEIC: counted as this many times its size (M75). */
const HEIC_TO_JPG = 3;

/** About how many bytes importing these photos writes: each original (a HEIC as the JPG it becomes) and its thumbnail (M75). */
export function importWriteBytes(photos: readonly { size: number; kind: PhotoKind }[]): number {
  return photos.reduce((sum, p) => sum + p.size * (p.kind === "heic" ? HEIC_TO_JPG : 1) + THUMBNAIL_BYTES, 0);
}

/** How many photos were over the size limit, and that limit in MB, for the message (M18b). */
export type TooBig = { files: number; limitMb: number };

/** How many photos were over the pixel limit, and that limit in megapixels, for the message (M70). */
export type TooManyPixels = { files: number; limitMp: number };

const tooBigPart = (files: number, limitMb: number | undefined) =>
  files > 0 && limitMb !== undefined ? { tooBig: { files, limitMb } } : {};

const tooManyPixelsPart = (files: number, limitMp: number | undefined) =>
  files > 0 && limitMp !== undefined ? { tooManyPixels: { files, limitMp } } : {};

/**
 * Width × height of each file that could be imported, from its header (M70); files that aren't a
 * photo, are over the size limit or have no readable header are left unread (undefined).
 */
async function pixelCounts(files: readonly DroppedFile[], maxPhotoMb: number | undefined): Promise<(number | undefined)[]> {
  const maxBytes = maxPhotoMb === undefined ? Infinity : maxPhotoMb * BYTES_PER_MB;
  return Promise.all(
    files.map(async (f) =>
      storedName(f.name) && f.data.byteLength <= maxBytes ? ((await readPixelCount(f.data)) ?? undefined) : undefined,
    ),
  );
}

/**
 * Imports a drop into a project. `overwrite`: stored names the user chose to replace (M23).
 * `maxPhotoMb`: files bigger than this are skipped before they're read (M18b); none when missing.
 * `maxPhotoMp`: photos whose header declares more pixels are skipped before they're decoded, and sharp
 * refuses to open them (M70); none when missing.
 * `minFreeDiskMb`: the drop is refused as `disk-full`, before anything is written, when the free disk
 * space minus what its photos will write is under this; only the files to write count, not skipped
 * files or duplicates (M75); no check when missing.
 * `maxProjectMb`: the drop is refused as `project-full`, before anything is written, when its bytes
 * would take the project's `sources/` and `exports/` over this; an overwrite counts by the size
 * difference (M76); no check when missing.
 * `onProgress(done, total)`: called with 0 before the first photo, then after each photo written or
 * found unreadable; `total` counts the photos to write, so skipped files and duplicates aren't in it (M22).
 * Throws `StorageError` `not-found` when the project doesn't exist.
 */
export async function importPhotos(
  storage: Storage,
  project: string,
  files: readonly DroppedFile[],
  options: {
    maxPhotos: number;
    maxPhotoMb?: number;
    maxPhotoMp?: number;
    minFreeDiskMb?: number;
    maxProjectMb?: number;
    overwrite?: readonly string[];
    onProgress?: (done: number, total: number) => void;
  },
): Promise<ImportResult> {
  const existing = (await storage.readPhotos(project)).map((p) => p.id);
  const pixels = options.maxPhotoMp === undefined ? [] : await pixelCounts(files, options.maxPhotoMb);
  const projectStorage =
    options.maxProjectMb === undefined ? undefined : { maxMb: options.maxProjectMb, ...(await storage.projectSize(project)) };
  const plan = planImport(
    files.map((f, i) => ({ name: f.name, size: f.data.byteLength, pixels: pixels[i] })),
    existing,
    { ...options, projectStorage },
  );
  if (!plan.ok) {
    const { tooBig, tooManyPixels, ...refused } = plan;
    const leftOut = { ...tooBigPart(tooBig, options.maxPhotoMb), ...tooManyPixelsPart(tooManyPixels, options.maxPhotoMp) };
    if (refused.reason === "limit") return { ...refused, ...leftOut };
    const { leftBytes, dropBytes, ...full } = refused;
    return {
      ...full,
      leftMb: Math.floor(leftBytes / BYTES_PER_MB),
      dropMb: Math.ceil(dropBytes / BYTES_PER_MB),
      ...leftOut,
    };
  }
  const maxPixels = options.maxPhotoMp === undefined ? undefined : photoPixelLimit(options.maxPhotoMp);
  const toWrite = plan.files.flatMap((p) => (p.action === "write" ? [{ size: files[p.index].data.byteLength, kind: p.kind }] : []));
  if (
    options.minFreeDiskMb !== undefined &&
    toWrite.length > 0 &&
    !enoughDiskSpace(await storage.freeSpace(), importWriteBytes(toWrite), options.minFreeDiskMb)
  ) {
    const count = (action: string) => plan.files.filter((p) => p.action === action).length;
    return {
      ok: false,
      reason: "disk-full",
      skipped: count("skip"),
      ...tooBigPart(count("too-big"), options.maxPhotoMb),
      ...tooManyPixelsPart(count("too-many-pixels"), options.maxPhotoMp),
    };
  }

  const imported: string[] = [];
  const duplicates: { file: string; name: string }[] = [];
  let skipped = 0;
  let tooBig = 0;
  let tooManyPixels = 0;
  const total = plan.files.filter((p) => p.action === "write").length;
  let done = 0;
  if (total > 0) options.onProgress?.(0, total);
  for (const planned of plan.files) {
    const file = files[planned.index];
    if (planned.action === "skip") {
      skipped++;
    } else if (planned.action === "too-big") {
      tooBig++;
    } else if (planned.action === "too-many-pixels") {
      tooManyPixels++;
    } else if (planned.action === "duplicate") {
      duplicates.push({ file: file.name, name: planned.name });
    } else {
      const { kind } = planned;
      const photo = await preparePhoto(file.data, { heic: kind === "heic", format: kind === "heic" ? "jpeg" : kind, maxPixels });
      if (photo) {
        await storage.savePhoto(project, { name: planned.name, ...photo });
        imported.push(planned.name);
      } else {
        skipped++;
      }
      options.onProgress?.(++done, total);
    }
  }
  return {
    ok: true,
    imported,
    duplicates,
    skipped,
    ...tooBigPart(tooBig, options.maxPhotoMb),
    ...tooManyPixelsPart(tooManyPixels, options.maxPhotoMp),
  };
}
