"use server";

/**
 * Server action for the project's Settings section (spec §4 Settings form, M13). Local single-user
 * app: no auth, but every value from the client is checked (the shape by storage).
 */
import { refresh } from "next/cache";
import { changeSettings, type SettingsChange } from "@/lib/arrange";
import { config } from "@/lib/config";
import { assertProjectReachable } from "@/lib/sessions/guard";
import { storage, StorageError, type Settings } from "@/lib/storage";
import { assertExportSize, sizeChanged } from "./size-limits";

/**
 * Saves a settings change at once (M13, M46). A ratio change with a layout comes back as `ratio`,
 * nothing saved, until it is sent again with `rearrange`: then the whole layout is rebuilt (M14).
 * A new name renames the folder; the page isn't refreshed then, since its address is gone: the
 * client moves to the new one. A size or DPI change that breaks the limits is rejected (M68, M69);
 * a project saved over them can still change its name, layout system or order.
 * Hosted mode: an alive session's project only (M95), and never a new name (M91).
 */
export async function saveSettings(
  project: string,
  settings: Settings,
  options: { rearrange?: boolean } = {},
): Promise<SettingsChange> {
  if (typeof project !== "string") throw new TypeError("project must be a string");
  if (typeof settings !== "object" || settings === null) throw new TypeError("settings must be an object");
  if (typeof settings.name !== "string") throw new TypeError("name must be a string");
  await assertProjectReachable(project);
  // Hosted mode: a session's project keeps its session ID as its name; renaming is switched off (M91, M93).
  if (config.appMode !== "local" && settings.name !== project) throw new Error("Not found");
  const saved = await storage.readSettings(project).catch((error: unknown) => {
    if (error instanceof StorageError) return null;
    throw error;
  });
  if (!saved || sizeChanged(saved, settings)) assertExportSize(settings);
  const seed = Math.floor(Math.random() * 2 ** 31);
  const result = await changeSettings(storage, project, settings, { seed, rearrange: options?.rearrange === true });
  if (result.status === "saved" && result.name === project) refresh();
  return result;
}
