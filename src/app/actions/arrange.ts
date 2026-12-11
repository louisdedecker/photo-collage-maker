"use server";

/**
 * Server actions for the collage layout (spec §4 Project screen). Local single-user app: no auth,
 * but every value from the client is checked. Hosted mode: an alive session's project only (M95).
 */
import { refresh } from "next/cache";
import { rearrange, restoreLayout } from "@/lib/arrange";
import { LAYOUT_SYSTEM_IDS, type Layout, type LayoutSystemId } from "@/lib/layout";
import { assertProjectReachable } from "@/lib/sessions/guard";
import { storage } from "@/lib/storage";

/** A Rearrange that saved: the layout it replaced (null when there was none), kept for undo (M45). */
export type Rearranged = { previous: Layout | null };

/**
 * Rearrange (M31): a new layout for the photos in the collage with a new seed, saved in
 * `layout.json` (M46). Returns null while the collage is empty (nothing saved).
 */
export async function rearrangeProject(name: string): Promise<Rearranged | null> {
  if (typeof name !== "string") throw new TypeError("name must be a string");
  await assertProjectReachable(name);
  const previous = await storage.readLayout(name);
  const seed = Math.floor(Math.random() * 2 ** 31);
  const layout = await rearrange(storage, name, seed);
  if (!layout) return null;
  refresh();
  return { previous };
}

/**
 * [Undo rearrange] (M45): saves the layout from before the last Rearrange back, and after a
 * Rearrange from the Layout setting (M58) that `layoutSystem` too. False (nothing saved) when it no
 * longer places exactly the photos in the collage.
 */
export async function undoRearrangeProject(name: string, layout: Layout, layoutSystem?: LayoutSystemId): Promise<boolean> {
  if (typeof name !== "string") throw new TypeError("name must be a string");
  if (typeof layout !== "object" || layout === null || typeof layout.frames !== "object" || layout.frames === null) {
    throw new TypeError("layout must be a layout");
  }
  if (layoutSystem !== undefined && !LAYOUT_SYSTEM_IDS.includes(layoutSystem)) throw new TypeError("unknown layout system");
  await assertProjectReachable(name);
  const restored = await restoreLayout(storage, name, layout, layoutSystem);
  if (restored) refresh();
  return restored;
}
