/**
 * Photo import (spec M18–M24): plans a drop on names, prepares each photo (HEIC → JPG, thumbnail,
 * size after EXIF orientation) and stores it through the storage layer. Server only.
 */
import { preparePhoto } from "@/lib/images";
import type { Storage } from "@/lib/storage";
import { planImport } from "./plan";

export { storedName } from "./plan";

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
    }
  /** The new photos don't fit under the limit: nothing was imported (M24). */
  | { ok: false; reason: "limit"; limit: number; fit: number; photos: number; skipped: number; tooBig?: TooBig };

/** How many photos were over the size limit, and that limit in MB, for the message (M18b). */
export type TooBig = { files: number; limitMb: number };

const tooBigPart = (files: number, limitMb: number | undefined) =>
  files > 0 && limitMb !== undefined ? { tooBig: { files, limitMb } } : {};

/**
 * Imports a drop into a project. `overwrite`: stored names the user chose to replace (M23).
 * `maxPhotoMb`: files bigger than this are skipped before they're read (M18b); none when missing.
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
    overwrite?: readonly string[];
    onProgress?: (done: number, total: number) => void;
  },
): Promise<ImportResult> {
  const existing = (await storage.readPhotos(project)).map((p) => p.id);
  const plan = planImport(
    files.map((f) => ({ name: f.name, size: f.data.byteLength })),
    existing,
    options,
  );
  if (!plan.ok) {
    const { tooBig, ...refused } = plan;
    return { reason: "limit", ...refused, ...tooBigPart(tooBig, options.maxPhotoMb) };
  }

  const imported: string[] = [];
  const duplicates: { file: string; name: string }[] = [];
  let skipped = 0;
  let tooBig = 0;
  const total = plan.files.filter((p) => p.action === "write").length;
  let done = 0;
  if (total > 0) options.onProgress?.(0, total);
  for (const planned of plan.files) {
    const file = files[planned.index];
    if (planned.action === "skip") {
      skipped++;
    } else if (planned.action === "too-big") {
      tooBig++;
    } else if (planned.action === "duplicate") {
      duplicates.push({ file: file.name, name: planned.name });
    } else {
      const { kind } = planned;
      const photo = await preparePhoto(file.data, { heic: kind === "heic", format: kind === "heic" ? "jpeg" : kind });
      if (photo) {
        await storage.savePhoto(project, { name: planned.name, ...photo });
        imported.push(planned.name);
      } else {
        skipped++;
      }
      options.onProgress?.(++done, total);
    }
  }
  return { ok: true, imported, duplicates, skipped, ...tooBigPart(tooBig, options.maxPhotoMb) };
}
