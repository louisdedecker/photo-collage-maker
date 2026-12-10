"use server";

/**
 * Server actions for a project's photos (spec §4 Project screen). Local single-user app: no auth,
 * but every value from the client is checked.
 */
import { refresh } from "next/cache";
import { removeProjectPhoto } from "@/lib/arrange";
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
