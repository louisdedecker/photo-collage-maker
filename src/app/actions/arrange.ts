"use server";

/**
 * Server actions for the collage layout (spec §4 Project screen). Local single-user app: no auth,
 * but every value from the client is checked.
 */
import { refresh } from "next/cache";
import { rearrange, restoreLayout } from "@/lib/arrange";
import type { Layout } from "@/lib/layout";
import { storage } from "@/lib/storage";

/** A Rearrange that saved: the layout it replaced (null when there was none), kept for undo (M45). */
export type Rearranged = { previous: Layout | null };

/**
 * Rearrange (M31) and the [Arrange] answer of M29: a new layout for every photo with a new seed,
 * saved in `layout.json` (M46). Returns null when the project has no photos (nothing saved).
 */
export async function rearrangeProject(name: string): Promise<Rearranged | null> {
  if (typeof name !== "string") throw new TypeError("name must be a string");
  const previous = await storage.readLayout(name);
  const seed = Math.floor(Math.random() * 2 ** 31);
  const layout = await rearrange(storage, name, seed);
  if (!layout) return null;
  refresh();
  return { previous };
}

/**
 * [Undo rearrange] (M45): saves the layout from before the last Rearrange back. False (nothing
 * saved) when it no longer places exactly the project's photos.
 */
export async function undoRearrangeProject(name: string, layout: Layout): Promise<boolean> {
  if (typeof name !== "string") throw new TypeError("name must be a string");
  if (typeof layout !== "object" || layout === null || typeof layout.frames !== "object" || layout.frames === null) {
    throw new TypeError("layout must be a layout");
  }
  const restored = await restoreLayout(storage, name, layout);
  if (restored) refresh();
  return restored;
}
