/**
 * Rearrange (M31): a new layout for every photo of a project, made by the project's layout system
 * with its order setting (M55, M59), saved in `layout.json`. Server only: reads and writes through storage.
 * The layout is computed once and saved; the browser only draws its frames (docs/layout-algorithm.md §8).
 */
import { getLayoutSystem, type Layout } from "@/lib/layout";
import type { Settings, Storage } from "@/lib/storage";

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
