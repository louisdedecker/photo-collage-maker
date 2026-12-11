"use server";

/**
 * Server actions for a project's photos (spec §4 Project screen). Local single-user app: no auth,
 * but every value from the client is checked. Hosted mode: an alive session's project only (M95).
 */
import { refresh } from "next/cache";
import { addToCollage as addToProjectCollage, cropProjectPhoto, removeFromCollage as removeFromProjectCollage, removeProjectPhoto, swapProjectPhotos } from "@/lib/arrange";
import { assertProjectReachable } from "@/lib/sessions/guard";
import { storage } from "@/lib/storage";

const newSeed = () => Math.floor(Math.random() * 2 ** 31);

/**
 * Library photos into the collage (M29 [Arrange], M38 [Add], M63 [Add all photos], M64, M65): a
 * new layout when the collage is empty, else a local rebuild (M37); saved. False (nothing saved)
 * when none of them can be added (already in the collage, or unknown).
 */
export async function addToCollage(name: string, photos: readonly string[]): Promise<boolean> {
  if (typeof name !== "string") throw new TypeError("name must be a string");
  if (!Array.isArray(photos) || !photos.every((p) => typeof p === "string")) throw new TypeError("photos must be strings");
  await assertProjectReachable(name);
  const layout = await addToProjectCollage(storage, name, photos, newSeed());
  if (!layout) return false;
  refresh();
  return true;
}

/**
 * × on a photo in the collage (M62): takes it out of the collage with a local rebuild, no
 * confirmation; the photo and its files stay in the library. False (nothing saved) when it isn't
 * in the collage.
 */
export async function removeFromCollage(name: string, photo: string): Promise<boolean> {
  if (typeof name !== "string") throw new TypeError("name must be a string");
  if (typeof photo !== "string") throw new TypeError("photo must be a string");
  await assertProjectReachable(name);
  const removed = await removeFromProjectCollage(storage, name, photo, newSeed());
  if (removed) refresh();
  return removed;
}

/**
 * × on a thumbnail, confirmed (M28): deletes the photo's original and thumbnail and takes it out
 * of the layout with a local rebuild (M37), saved. Not undoable. Throws for an unknown photo.
 */
export async function removePhoto(name: string, photo: string): Promise<void> {
  if (typeof name !== "string") throw new TypeError("name must be a string");
  if (typeof photo !== "string") throw new TypeError("photo must be a string");
  await assertProjectReachable(name);
  await removeProjectPhoto(storage, name, photo, newSeed());
  refresh();
}

/**
 * A photo dropped onto another in the collage (M36): the two swap places with a local rebuild
 * (M37), saved. False (nothing saved) when there is nothing to swap: no layout, the same photo,
 * or a photo not in the layout.
 */
export async function swapPhotos(name: string, a: string, b: string): Promise<boolean> {
  if (typeof name !== "string") throw new TypeError("name must be a string");
  if (typeof a !== "string" || typeof b !== "string") throw new TypeError("photos must be strings");
  await assertProjectReachable(name);
  const layout = await swapProjectPhotos(storage, name, a, b, newSeed());
  if (!layout) return false;
  refresh();
  return true;
}

/**
 * Crop mode (M40, M41): saves where the photo sits in its frame (cropX / cropY, 0.5 = centred,
 * kept between 0 and 1). False (nothing saved) when there is no layout or the photo isn't in it.
 */
export async function cropPhoto(name: string, photo: string, cropX: number, cropY: number): Promise<boolean> {
  if (typeof name !== "string") throw new TypeError("name must be a string");
  if (typeof photo !== "string") throw new TypeError("photo must be a string");
  if (!Number.isFinite(cropX) || !Number.isFinite(cropY)) throw new TypeError("crop must be finite numbers");
  await assertProjectReachable(name);
  const layout = await cropProjectPhoto(storage, name, photo, cropX, cropY);
  if (!layout) return false;
  refresh();
  return true;
}
