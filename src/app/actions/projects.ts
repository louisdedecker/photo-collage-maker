"use server";

/**
 * Server actions for the home screen: new project and the project menu (spec §4 Home screen: M2, M4, M6).
 * Local single-user app: no auth, but every value from the client is checked. Switched off in the
 * hosted mode: refused by the server (M91).
 */
import { refresh } from "next/cache";
import { assertLocalMode } from "@/lib/sessions/guard";
import { storage, StorageError, type NameResult, type Settings } from "@/lib/storage";
import { assertExportSize } from "./size-limits";

function requireString(value: unknown, what: string): string {
  if (typeof value !== "string") throw new TypeError(`${what} must be a string`);
  return value;
}

/**
 * Creates the project folder with `settings.json` and empty `sources/`, `thumbnails/`, `exports/` (M2).
 * Returns which name rule failed, if any (M3); values that don't fit `settings.json` or break the
 * export size limits (M68, M69) are rejected.
 */
export async function createProject(settings: Settings): Promise<NameResult> {
  assertLocalMode();
  if (typeof settings !== "object" || settings === null) throw new TypeError("settings must be an object");
  assertExportSize(settings);
  const result = await storage.createProject({ ...settings, name: requireString(settings.name, "name") });
  if (result.ok) refresh();
  return result;
}

/** Renames a project folder; returns which name rule failed, if any (M3, M4). */
export async function renameProject(from: string, to: string): Promise<NameResult> {
  assertLocalMode();
  const result = await storage.renameProject(requireString(from, "from"), requireString(to, "to"));
  if (result.ok) refresh();
  return result;
}

/** Removes a project folder and everything in it (M6). A project that is already gone is fine. */
export async function deleteProject(name: string): Promise<void> {
  assertLocalMode();
  try {
    await storage.deleteProject(requireString(name, "name"));
  } catch (error) {
    if (!(error instanceof StorageError && error.kind === "not-found")) throw error;
  }
  refresh();
}
