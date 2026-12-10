"use server";

/**
 * Server actions for the home screen's project menu (spec §4 Home screen: M4, M6).
 * Local single-user app: no auth, but every value from the client is checked.
 */
import { refresh } from "next/cache";
import { storage, StorageError, type NameResult } from "@/lib/storage";

function requireString(value: unknown, what: string): string {
  if (typeof value !== "string") throw new TypeError(`${what} must be a string`);
  return value;
}

/** Renames a project folder; returns which name rule failed, if any (M3, M4). */
export async function renameProject(from: string, to: string): Promise<NameResult> {
  const result = await storage.renameProject(requireString(from, "from"), requireString(to, "to"));
  if (result.ok) refresh();
  return result;
}

/** Removes a project folder and everything in it (M6). A project that is already gone is fine. */
export async function deleteProject(name: string): Promise<void> {
  try {
    await storage.deleteProject(requireString(name, "name"));
  } catch (error) {
    if (!(error instanceof StorageError && error.kind === "not-found")) throw error;
  }
  refresh();
}
