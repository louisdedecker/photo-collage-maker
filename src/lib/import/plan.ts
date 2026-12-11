/**
 * Which file of a drop goes where, decided on names, file sizes and the pixel counts read from the
 * headers, before any image is decoded (spec M18, M18b, M23, M23b, M24, M70, M76).
 * Pure: no file access.
 */
import { isPlainFileName } from "@/lib/storage/names";

/** Photo kinds the import accepts (M18); HEIC is converted to JPG (M19). */
export type PhotoKind = "jpeg" | "png" | "webp" | "heic";

const KINDS: Record<string, PhotoKind> = {
  jpg: "jpeg",
  jpeg: "jpeg",
  png: "png",
  webp: "webp",
  heic: "heic",
  heif: "heic",
};

/** The name a file is stored under: its file name without folders; HEIC becomes `.jpg` (M19, M23). */
export function storedName(path: string): { name: string; kind: PhotoKind } | null {
  const base = path.split(/[\\/]/).pop() ?? "";
  // Hidden files (e.g. macOS `._IMG_1.jpg` resource files) are not photos; nor is a name storage
  // would refuse (`..`, NUL; M74).
  if (!isPlainFileName(base)) return null;
  const dot = base.lastIndexOf(".");
  if (dot <= 0) return null;
  const kind = KINDS[base.slice(dot + 1).toLowerCase()];
  if (!kind) return null;
  return { name: kind === "heic" ? `${base.slice(0, dot)}.jpg` : base, kind };
}

/** Names on disk are compared ignoring case: macOS and Windows folders do. */
const key = (name: string) => name.toLowerCase();

/** `IMG_1.jpg`, 2 → `IMG_1-2.jpg` */
function numbered(name: string, n: number): string {
  const dot = name.lastIndexOf(".");
  return `${name.slice(0, dot)}-${n}${name.slice(dot)}`;
}

/** Bytes in one MB of the photo size limit: 1,000,000, as Finder shows file sizes (M18b). */
export const BYTES_PER_MB = 1_000_000;

/** Pixels in one MP of the photo pixel limit (M70). */
export const PIXELS_PER_MP = 1_000_000;

/** The photo pixel limit in whole pixels, as sharp's `limitInputPixels` takes it (M70). */
export const photoPixelLimit = (maxPhotoMp: number) => Math.round(maxPhotoMp * PIXELS_PER_MP);

/**
 * A dropped file as the plan sees it: its name (folders allowed), its size in bytes and, when its
 * header could be read, its width × height (M70).
 */
export type DropEntry = { name: string; size: number; pixels?: number };

export type PlannedFile =
  | { index: number; action: "skip" }
  | { index: number; action: "too-big" }
  | { index: number; action: "too-many-pixels" }
  | { index: number; action: "write"; name: string; kind: PhotoKind }
  | { index: number; action: "duplicate"; name: string };

/** Files left out of a refused drop, counted for the messages. */
type LeftOut = { skipped: number; tooBig: number; tooManyPixels: number };

export type ImportPlan =
  | { ok: true; files: PlannedFile[] }
  /** The new photos don't fit under `maxPhotos` (M24). */
  | ({ ok: false; reason: "limit"; limit: number; fit: number; photos: number } & LeftOut)
  /** The new bytes would take the project over its storage limit (M76); `leftBytes` is never under 0. */
  | ({ ok: false; reason: "project-full"; limitMb: number; leftBytes: number; dropBytes: number } & LeftOut);

/**
 * What the project takes against its storage limit (M76): the limit in MB, the bytes used now, and
 * each original's bytes by stored name, so an overwrite counts by the difference.
 */
export type ProjectStorage = { maxMb: number; bytes: number; photos: Readonly<Record<string, number>> };

/**
 * Plans a drop:
 * - unsupported files are skipped (M18);
 * - photos bigger than `maxPhotoMb` are skipped too, as `too-big` (M18b); they don't count against `maxPhotos`;
 * - photos with more pixels than `maxPhotoMp` are skipped as `too-many-pixels` (M70); they don't count either;
 * - the later of two files with the same stored name is renamed `-2`, `-3`, … to a name free in the drop and the project (M23b);
 * - a name already in the project is a duplicate, not written, unless it's in `overwrite`; then it's written under the existing name (M23);
 * - when the new photos don't all fit under `maxPhotos`, the whole drop is refused (M24). Duplicates and overwrites aren't new photos;
 * - then, when the bytes it writes would take the project over `projectStorage.maxMb`, the whole drop is refused too (M76):
 *   only files to write count, an overwrite by its size minus the original's. No check without `projectStorage`.
 */
export function planImport(
  entries: readonly DropEntry[],
  existing: readonly string[],
  options: {
    maxPhotos: number;
    maxPhotoMb?: number;
    maxPhotoMp?: number;
    overwrite?: readonly string[];
    projectStorage?: ProjectStorage;
  },
): ImportPlan {
  const inProject = new Map(existing.map((name) => [key(name), name]));
  const overwrite = new Set((options.overwrite ?? []).map(key));
  const maxBytes = options.maxPhotoMb === undefined ? Infinity : options.maxPhotoMb * BYTES_PER_MB;
  const maxPixels = options.maxPhotoMp === undefined ? Infinity : photoPixelLimit(options.maxPhotoMp);
  const tooBig = entries.map((entry) => storedName(entry.name) !== null && entry.size > maxBytes);
  const tooManyPixels = entries.map(
    (entry, index) => storedName(entry.name) !== null && !tooBig[index] && (entry.pixels ?? 0) > maxPixels,
  );
  // A file over a limit plays no part in the names: it's never stored.
  const named = entries.map((entry, index) => (tooBig[index] || tooManyPixels[index] ? null : storedName(entry.name)));

  // A file keeps its own name when it's the first with that name in the drop; the others are renamed.
  const firsts = new Set<number>();
  const taken = new Set(inProject.keys());
  const seen = new Set<string>();
  named.forEach((stored, index) => {
    if (!stored || seen.has(key(stored.name))) return;
    seen.add(key(stored.name));
    firsts.add(index);
    taken.add(key(stored.name));
  });

  const files = named.map((stored, index): PlannedFile => {
    if (tooBig[index]) return { index, action: "too-big" };
    if (tooManyPixels[index]) return { index, action: "too-many-pixels" };
    if (!stored) return { index, action: "skip" };
    if (!firsts.has(index)) {
      let n = 2;
      while (taken.has(key(numbered(stored.name, n)))) n++;
      const name = numbered(stored.name, n);
      taken.add(key(name));
      return { index, action: "write", name, kind: stored.kind };
    }
    const existingName = inProject.get(key(stored.name));
    if (existingName === undefined) return { index, action: "write", name: stored.name, kind: stored.kind };
    if (overwrite.has(key(existingName))) return { index, action: "write", name: existingName, kind: stored.kind };
    return { index, action: "duplicate", name: existingName };
  });

  const leftOut = (): LeftOut => ({
    skipped: files.filter((f) => f.action === "skip").length,
    tooBig: files.filter((f) => f.action === "too-big").length,
    tooManyPixels: files.filter((f) => f.action === "too-many-pixels").length,
  });
  const newPhotos = files.filter((f) => f.action === "write" && !inProject.has(key(f.name))).length;
  const fit = Math.max(0, options.maxPhotos - existing.length);
  if (newPhotos > fit) {
    return { ok: false, reason: "limit", limit: options.maxPhotos, fit, photos: newPhotos, ...leftOut() };
  }

  const storage = options.projectStorage;
  if (storage) {
    // An overwrite replaces the original: only the difference is new (§6 Project storage).
    const dropBytes = files.reduce(
      (sum, f) => (f.action === "write" ? sum + entries[f.index].size - (storage.photos[f.name] ?? 0) : sum),
      0,
    );
    const maxBytes = storage.maxMb * BYTES_PER_MB;
    if (dropBytes > 0 && storage.bytes + dropBytes > maxBytes) {
      const leftBytes = Math.max(0, maxBytes - storage.bytes);
      return { ok: false, reason: "project-full", limitMb: storage.maxMb, leftBytes, dropBytes, ...leftOut() };
    }
  }
  return { ok: true, files };
}
