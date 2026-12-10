/**
 * The collage on the server: Rearrange (M31), adding photos from the library (M29, M38, M63–M65),
 * taking one out (M62), deleting one (M28), swap, crop, overwrite and settings changes. Each reads
 * and writes through storage and saves `layout.json`. The library is every imported photo; the
 * collage is the photos with a frame in the layout; an empty collage is no layout.
 * The layout is computed once and saved; the browser only draws its frames (docs/layout-algorithm.md §8).
 */
import {
  addPhotos,
  clampCrop,
  getLayoutSystem,
  removePhoto,
  replacePhoto,
  swapPhotos,
  type Layout,
  type LayoutSystemId,
  type Photo,
} from "@/lib/layout";
import { sameRatio } from "@/lib/size";
import { checkProjectName, type NameRule, type Settings, type Storage } from "@/lib/storage";

/** Width ÷ height of the canvas; px or cm, the ratio is the same. */
export const canvasRatio = (settings: Pick<Settings, "width" | "height">) => settings.width / settings.height;

/** A whole new layout for `photos`, by the project's layout system with its order setting (M55, M59). */
function build(settings: Settings, photos: readonly Photo[], seed: number): Layout {
  return getLayoutSystem(settings.layoutSystem).arrange(photos, canvasRatio(settings), seed, { order: settings.order }).layout;
}

/**
 * Rearrange (M31): a new layout for the photos in the collage (not the whole library), saved.
 * Null (nothing saved) while the collage is empty.
 */
export async function rearrange(storage: Storage, project: string, seed: number): Promise<Layout | null> {
  const [settings, photos, layout] = await Promise.all([
    storage.readSettings(project),
    storage.readPhotos(project),
    storage.readLayout(project),
  ]);
  const placed = layout ? photos.filter((p) => layout.frames[p.id]) : [];
  if (placed.length === 0) return null;
  const next = build(settings, placed, seed);
  await storage.writeLayout(project, next);
  return next;
}

/**
 * Adds library photos to the collage, saved: [Arrange] / [Add] after an import (M29, M38),
 * [Add all photos] (M63), a double-click or a drag from the left pane (M64, M65). With an empty
 * collage they get a new layout, like Rearrange; otherwise they are placed where they fit best by a
 * local rebuild (M37) and the rest of the collage mostly stays put. Photos already in the collage
 * or not in the library are left out; null (nothing saved) when none is left.
 */
export async function addToCollage(
  storage: Storage,
  project: string,
  ids: readonly string[],
  seed: number,
): Promise<Layout | null> {
  const [settings, photos, layout] = await Promise.all([
    storage.readSettings(project),
    storage.readPhotos(project),
    storage.readLayout(project),
  ]);
  const wanted = new Set(ids);
  const added = photos.filter((p) => wanted.has(p.id) && !layout?.frames[p.id]);
  if (added.length === 0) return null;
  let next: Layout;
  if (!layout) {
    next = build(settings, added, seed);
  } else {
    const placed = photos.filter((p) => layout.frames[p.id]);
    next = addPhotos(layout, added, { photos: [...placed, ...added], canvasRatio: canvasRatio(settings), seed }).layout;
  }
  await storage.writeLayout(project, next);
  return next;
}

/**
 * × on a photo in the collage (M62): takes it out of the collage with a local rebuild (M37); its
 * files stay and it stays in the library. The last photo leaves an empty collage (no layout).
 * False (nothing saved) when there is no layout or the photo isn't in it.
 */
export async function removeFromCollage(storage: Storage, project: string, photo: string, seed: number): Promise<boolean> {
  const [settings, photos, layout] = await Promise.all([
    storage.readSettings(project),
    storage.readPhotos(project),
    storage.readLayout(project),
  ]);
  if (!layout?.frames[photo]) return false;
  const remaining = photos.filter((p) => p.id !== photo && layout.frames[p.id]);
  const next =
    remaining.length === 0
      ? null
      : removePhoto(layout, photo, { photos: remaining, canvasRatio: canvasRatio(settings), seed }).layout;
  await storage.writeLayout(project, next);
  return true;
}

/**
 * Undo rearrange (M45): saves `layout` back, only when it places exactly the photos in the collage
 * now (else false, nothing saved). `layoutSystem`: after a Rearrange from the Layout setting (M58),
 * the setting is put back too. The shape is checked by storage (`invalid` error).
 */
export async function restoreLayout(
  storage: Storage,
  project: string,
  layout: Layout,
  layoutSystem?: LayoutSystemId,
): Promise<boolean> {
  const [settings, current] = await Promise.all([storage.readSettings(project), storage.readLayout(project)]);
  if (!current) return false;
  const placed = Object.keys(layout.frames ?? {});
  const now = new Set(Object.keys(current.frames));
  if (placed.length !== now.size || !placed.every((id) => now.has(id))) return false;
  await storage.writeLayout(project, layout);
  if (layoutSystem && layoutSystem !== settings.layoutSystem) await storage.writeSettings(project, { ...settings, layoutSystem });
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
 * After an import (M23c): when the project has a layout, overwritten photos in the collage keep
 * their place (crop centred; a new shape rebuilds their group, pinned); saved. New photos are not
 * placed: they stay in the library until the user adds them (M29, M38). `before`: the project's
 * photos before the import; `imported`: the stored names written (new and overwritten). Returns
 * the layout, or null when there is none.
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
  if (!layout) return null;
  const previous = new Map(before.map((p) => [p.id, p]));
  const replaced = imported.filter((id) => previous.has(id) && layout.frames[id]);
  if (replaced.length === 0) return layout;
  let next = layout;
  replaced.forEach((id, i) => {
    const placed = photos.filter((p) => next.frames[p.id]);
    next = replacePhoto(next, previous.get(id)!, { photos: placed, canvasRatio: canvasRatio(settings), seed: seed + i }).layout;
  });
  await storage.writeLayout(project, next);
  return next;
}

/**
 * A settings change from the project screen (M13): `saved` (under `name`, the project's name
 * after it; `previous`: the layout and layout system a Rearrange from the Layout setting replaced,
 * for undo, M45), `bad-name` (a name rule, M3; nothing saved), `ratio` (M14: the project has a
 * layout and the canvas shape changes) or `system` (M58: the project has a layout and the layout
 * system changes); nothing saved for those two until the change comes again with `rearrange`.
 */
export type SettingsChange =
  | { status: "saved"; name: string; rearranged: boolean; previous?: { layout: Layout; layoutSystem: LayoutSystemId } }
  | { status: "bad-name"; rule: NameRule }
  | { status: "ratio" }
  | { status: "system" };

/**
 * Saves the project's settings (M13, M46). A new name renames the folder (name rules apply). A
 * same-ratio size change, a DPI, unit or order change keeps the layout (M14b, M59), and so does
 * any change without a layout. A ratio change (M14) or a layout system change (M58) with a layout
 * needs `rearrange`: then the whole layout is rebuilt with `seed` (M31); only the layout system
 * change can be undone. Values that don't fit `settings.json` are `invalid`.
 */
export async function changeSettings(
  storage: Storage,
  project: string,
  settings: Settings,
  options: { seed: number; rearrange?: boolean },
): Promise<SettingsChange> {
  const [current, layout] = await Promise.all([storage.readSettings(project), storage.readLayout(project)]);
  const reshaped = layout !== null && !sameRatio(current, settings);
  const newSystem = layout !== null && current.layoutSystem !== settings.layoutSystem;
  if (reshaped && !options.rearrange) return { status: "ratio" };
  if (newSystem && !options.rearrange) return { status: "system" };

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
  if (!layout || (!reshaped && !newSystem)) return { status: "saved", name, rearranged: false };
  await rearrange(storage, name, options.seed);
  // A layout on a canvas of another shape can't come back (M45); one of another system can.
  return reshaped
    ? { status: "saved", name, rearranged: true }
    : { status: "saved", name, rearranged: true, previous: { layout, layoutSystem: current.layoutSystem } };
}
