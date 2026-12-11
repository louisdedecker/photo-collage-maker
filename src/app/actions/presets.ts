"use server";

/**
 * Server actions for the shared presets in the settings form (spec §4 Settings form: M10, M11, M11b).
 * Local single-user app: no auth, but every value from the client is checked.
 */
import { refresh } from "next/cache";
import { storage, type Preset, type PresetResult } from "@/lib/storage";
import { assertExportSize } from "./size-limits";

/**
 * Saves the size, unit and DPI as a new shared preset; returns the new list or the broken name rule
 * (M10). A size or DPI over the limits is rejected (M68, M69).
 */
export async function savePreset(preset: Preset): Promise<PresetResult> {
  if (typeof preset !== "object" || preset === null) throw new TypeError("preset must be an object");
  if (typeof preset.name !== "string") throw new TypeError("name must be a string");
  const { name, width, height, unit, dpi } = preset;
  assertExportSize({ width, height, unit, dpi });
  const result = await storage.addPreset({ name, width, height, unit, dpi });
  if (result.ok) refresh();
  return result;
}

/** Deletes a shared preset, default ones included; returns the new list (M11). */
export async function deletePreset(name: string): Promise<Preset[]> {
  if (typeof name !== "string") throw new TypeError("name must be a string");
  const presets = await storage.deletePreset(name);
  refresh();
  return presets;
}

/** Adds back the missing default presets, never a duplicate; returns the new list (M11b). */
export async function restoreDefaultPresets(): Promise<Preset[]> {
  const presets = await storage.restoreDefaultPresets();
  refresh();
  return presets;
}
