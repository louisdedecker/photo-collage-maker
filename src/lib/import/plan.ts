/**
 * Which file of a drop goes where, decided on names alone, before any image is read (spec M18, M23, M23b, M24).
 * Pure: no file access.
 */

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
  // Hidden files (e.g. macOS `._IMG_1.jpg` resource files) are not photos.
  if (base.startsWith(".")) return null;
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

export type PlannedFile =
  | { index: number; action: "skip" }
  | { index: number; action: "write"; name: string; kind: PhotoKind }
  | { index: number; action: "duplicate"; name: string };

export type ImportPlan =
  | { ok: true; files: PlannedFile[] }
  | { ok: false; limit: number; fit: number; photos: number; skipped: number };

/**
 * Plans a drop:
 * - unsupported files are skipped (M18);
 * - the later of two files with the same stored name is renamed `-2`, `-3`, … to a name free in the drop and the project (M23b);
 * - a name already in the project is a duplicate, not written, unless it's in `overwrite`; then it's written under the existing name (M23);
 * - when the new photos don't all fit under `maxPhotos`, the whole drop is refused (M24). Duplicates and overwrites aren't new photos.
 */
export function planImport(
  paths: readonly string[],
  existing: readonly string[],
  options: { maxPhotos: number; overwrite?: readonly string[] },
): ImportPlan {
  const inProject = new Map(existing.map((name) => [key(name), name]));
  const overwrite = new Set((options.overwrite ?? []).map(key));
  const named = paths.map((path) => storedName(path));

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

  const newPhotos = files.filter((f) => f.action === "write" && !inProject.has(key(f.name))).length;
  const fit = Math.max(0, options.maxPhotos - existing.length);
  if (newPhotos > fit) {
    const skipped = files.filter((f) => f.action === "skip").length;
    return { ok: false, limit: options.maxPhotos, fit, photos: newPhotos, skipped };
  }
  return { ok: true, files };
}
