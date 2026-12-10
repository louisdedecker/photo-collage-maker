/**
 * Rearrange (M31): a new layout for every photo of a project, made by the project's layout system
 * with its order setting (M55, M59), saved in `layout.json`. Server only: reads and writes through storage.
 * The layout is computed once and saved; the browser only draws its frames (docs/layout-algorithm.md §8).
 */
import { addPhotos, clampCrop, getLayoutSystem, removePhoto, replacePhoto, swapPhotos, type Layout, type Photo } from "@/lib/layout";
import { sameRatio } from "@/lib/size";
import { checkProjectName, type NameRule, type Settings, type Storage } from "@/lib/storage";

/** Width ÷ height of the canvas; px or cm, the ratio is the same. */
export const canvasRatio = (settings: Pick<Settings, "width" | "height">) => settings.width / settings.height;

/** Builds and saves a new layout with `seed`; null (nothing saved) when the project has no photos. */
export async function rearrange(storage: Storage, project: string, seed: number): Promise<Layout | null> {
  const [settings, photos] = await Promise.all([storage.readSettings(project), storage.readPhotos(project)]);
  if (photos.length === 0) return null;
  const { layout } = getLayoutSystem(settings.layoutSystem).arrange(photos, canvasRatio(settings), seed, {
    order: settings.order,
  });
  await storage.writeLayout(project, layout);
  return layout;
}

/**
 * Undo rearrange (M45): saves `layout` back, only when it places exactly the project's photos
 * (else false, nothing saved). The shape is checked by storage (`invalid` error).
 */
export async function restoreLayout(storage: Storage, project: string, layout: Layout): Promise<boolean> {
  const photos = await storage.readPhotos(project);
  const placed = Object.keys(layout.frames ?? {});
  const ids = new Set(photos.map((p) => p.id));
  if (placed.length !== ids.size || !placed.every((id) => ids.has(id))) return false;
  await storage.writeLayout(project, layout);
  return true;
}

/**
 * Remove photo (M28): deletes the photo's files and takes it out of the layout with a local
 * rebuild (M37), so the rest of the collage mostly stays put; `seed` drives the rebuild. The
 * layout's last photo leaves the project without a layout. `not-found` for an unknown photo.
 */
export async function removeProjectPhoto(storage: Storage, project: string, photo: string, seed: number): Promise<void> {
  const [settings, photos, layout] = await Promise.all([
    storage.readSettings(project),
    storage.readPhotos(project),
    storage.readLayout(project),
  ]);
  let next = layout;
  if (layout?.frames[photo]) {
    const remaining = photos.filter((p) => p.id !== photo && layout.frames[p.id]);
    next =
      remaining.length === 0
        ? null
        : removePhoto(layout, photo, { photos: remaining, canvasRatio: canvasRatio(settings), seed }).layout;
  }
  await storage.deletePhoto(project, photo, next);
}

/**
 * Swap (M36): photo `a` was dropped onto photo `b`. Each takes the other's place and keeps it;
 * only the group around them is rebuilt, widening while a photo would be over-cropped (M37);
 * saved. Returns the new layout, or null (nothing saved) when there is no layout, `a` is `b`, or
 * either photo isn't placed in it.
 */
export async function swapProjectPhotos(
  storage: Storage,
  project: string,
  a: string,
  b: string,
  seed: number,
): Promise<Layout | null> {
  const [settings, photos, layout] = await Promise.all([
    storage.readSettings(project),
    storage.readPhotos(project),
    storage.readLayout(project),
  ]);
  if (!layout || a === b || !layout.frames[a] || !layout.frames[b]) return null;
  const placed = photos.filter((p) => layout.frames[p.id]);
  const { layout: next } = swapPhotos(layout, a, b, { photos: placed, canvasRatio: canvasRatio(settings), seed });
  await storage.writeLayout(project, next);
  return next;
}

/**
 * Crop mode (M40, M41): saves where the photo sits in its frame (cropX / cropY, 0.5 = centred),
 * kept between 0 and 1 so the frame stays covered; nothing else changes. Returns the new layout,
 * or null (nothing saved) when there is no layout or the photo isn't placed in it.
 */
export async function cropProjectPhoto(
  storage: Storage,
  project: string,
  photo: string,
  cropX: number,
  cropY: number,
): Promise<Layout | null> {
  const layout = await storage.readLayout(project);
  const frame = layout?.frames[photo];
  if (!layout || !frame) return null;
  const next: Layout = {
    ...layout,
    frames: { ...layout.frames, [photo]: { ...frame, cropX: clampCrop(cropX), cropY: clampCrop(cropY) } },
  };
  await storage.writeLayout(project, next);
  return next;
}

/**
 * After an import (M38, M23c): when the project has a layout, overwritten photos keep their place
 * (crop centred; a new shape rebuilds their group, pinned) and new photos are placed with a local
 * rebuild (M37), not a full rearrange; saved. `before`: the project's photos before the import;
 * `imported`: the stored names written (new and overwritten). Returns the layout, or null (nothing
 * saved) when there is none: the offer to arrange asks instead (M29).
 */
export async function placeImported(
  storage: Storage,
  project: string,
  before: readonly Photo[],
  imported: readonly string[],
  seed: number,
): Promise<Layout | null> {
  const [settings, photos, layout] = await Promise.all([
    storage.readSettings(project),
    storage.readPhotos(project),
    storage.readLayout(project),
  ]);
  if (!layout || imported.length === 0) return layout;
  const ratio = canvasRatio(settings);
  const previous = new Map(before.map((p) => [p.id, p]));
  let next = layout;
  imported.forEach((id, i) => {
    const old = previous.get(id);
    if (!old || !next.frames[id]) return;
    const placed = photos.filter((p) => next.frames[p.id]);
    next = replacePhoto(next, old, { photos: placed, canvasRatio: ratio, seed: seed + i }).layout;
  });
  const added = photos.filter((p) => !next.frames[p.id]);
  if (added.length > 0) next = addPhotos(next, added, { photos, canvasRatio: ratio, seed: seed + imported.length }).layout;
  await storage.writeLayout(project, next);
  return next;
}

/**
 * A settings change from the project screen (M13): `saved` (under `name`, the project's name
 * after it), `bad-name` (a name rule, M3; nothing saved) or `ratio` (M14: the project has a
 * layout and the canvas shape changes; nothing saved until it comes again with `rearrange`).
 */
export type SettingsChange =
  | { status: "saved"; name: string; rearranged: boolean }
  | { status: "bad-name"; rule: NameRule }
  | { status: "ratio" };

/**
 * Saves the project's settings (M13, M46). A new name renames the folder (name rules apply). A
 * same-ratio size change, a DPI, unit, layout system or order change keeps the layout (M14b, M58,
 * M59). A ratio change with a layout needs `rearrange`: then the whole layout is rebuilt with
 * `seed` on the new canvas (M14, M31). Values that don't fit `settings.json` are `invalid`.
 */
export async function changeSettings(
  storage: Storage,
  project: string,
  settings: Settings,
  options: { seed: number; rearrange?: boolean },
): Promise<SettingsChange> {
  const [current, layout] = await Promise.all([storage.readSettings(project), storage.readLayout(project)]);
  const reshaped = layout !== null && !sameRatio(current, settings);
  if (reshaped && !options.rearrange) return { status: "ratio" };

  const name = settings.name.trim();
  const renamed = name !== project;
  if (renamed) {
    const rule = checkProjectName(name, await storage.listProjects(), project);
    if (rule) return { status: "bad-name", rule };
  }
  // Written under the old name first, so values that don't fit are refused before the folder moves.
  await storage.writeSettings(project, { ...settings, name: project });
  if (renamed) {
    const result = await storage.renameProject(project, name);
    if (!result.ok) return { status: "bad-name", rule: result.rule };
  }
  if (reshaped) await rearrange(storage, name, options.seed);
  return { status: "saved", name, rearranged: reshaped };
}
