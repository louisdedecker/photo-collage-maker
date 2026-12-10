"use server";

/**
 * Server actions for a project's photos (spec §4 Project screen). Local single-user app: no auth,
 * but every value from the client is checked.
 */
import { refresh } from "next/cache";
import { cropProjectPhoto, removeProjectPhoto, swapProjectPhotos } from "@/lib/arrange";
import { storage } from "@/lib/storage";

/**
 * × on a thumbnail, confirmed (M28): deletes the photo's original and thumbnail and takes it out
 * of the layout with a local rebuild (M37), saved. Not undoable. Throws for an unknown photo.
 */
export async function removePhoto(name: string, photo: string): Promise<void> {
  if (typeof name !== "string") throw new TypeError("name must be a string");
  if (typeof photo !== "string") throw new TypeError("photo must be a string");
  const seed = Math.floor(Math.random() * 2 ** 31);
  await removeProjectPhoto(storage, name, photo, seed);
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
  const seed = Math.floor(Math.random() * 2 ** 31);
  const layout = await swapProjectPhotos(storage, name, a, b, seed);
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
  const layout = await cropProjectPhoto(storage, name, photo, cropX, cropY);
  if (!layout) return false;
  refresh();
  return true;
}
