"use server";

/**
 * Server actions for the collage layout (spec §4 Project screen). Local single-user app: no auth,
 * but every value from the client is checked.
 */
import { refresh } from "next/cache";
import { rearrange } from "@/lib/arrange";
import { storage } from "@/lib/storage";

/**
 * Rearrange (M31) and the [Arrange] answer of M29: a new layout for every photo with a new seed,
 * saved in `layout.json` (M46). Returns false when the project has no photos (nothing saved).
 */
export async function rearrangeProject(name: string): Promise<boolean> {
  if (typeof name !== "string") throw new TypeError("name must be a string");
  const seed = Math.floor(Math.random() * 2 ** 31);
  const layout = await rearrange(storage, name, seed);
  if (layout) refresh();
  return layout !== null;
}
