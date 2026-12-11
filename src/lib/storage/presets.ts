/**
 * Shared presets (spec M9 to M12): pure list operations, no file access, so forms can use them too.
 * The storage layer reads and writes the list in `presets.json`.
 */
import { isNameTooLong } from "./names";
import type { Preset } from "./schemas";

/** Which rule a preset name breaks: empty, too long (M73), or already used by another preset. */
export type PresetRule = "required" | "too-long" | "unique";

export type PresetResult = { ok: true; presets: Preset[] } | { ok: false; rule: PresetRule };

/** The presets that ship by default: two puzzles, A4 and A3, all at 300 dpi (M9). */
export const DEFAULT_PRESETS: Preset[] = [
  { name: "Puzzle landscape", width: 64, height: 48, unit: "cm", dpi: 300 },
  { name: "Puzzle portrait", width: 48, height: 64, unit: "cm", dpi: 300 },
  { name: "A4 landscape", width: 29.7, height: 21, unit: "cm", dpi: 300 },
  { name: "A4 portrait", width: 21, height: 29.7, unit: "cm", dpi: 300 },
  { name: "A3 landscape", width: 42, height: 29.7, unit: "cm", dpi: 300 },
  { name: "A3 portrait", width: 29.7, height: 42, unit: "cm", dpi: 300 },
];

/** The preset a new collage starts with (M9, M82): A3 landscape. */
export const DEFAULT_PRESET: Preset = DEFAULT_PRESETS.find((p) => p.name === "A3 landscape")!;

/** The values a preset fills in the settings form (M12). */
export type PresetSize = Omit<Preset, "name">;

/** The first rule `name` breaks, or null. Spaces around the name and case are ignored. */
export function checkPresetName(name: string, presets: readonly Preset[]): PresetRule | null {
  const lower = name.trim().toLowerCase();
  if (lower === "") return "required";
  if (isNameTooLong(lower)) return "too-long";
  if (presets.some((p) => p.name.trim().toLowerCase() === lower)) return "unique";
  return null;
}

/** The list with `preset` added at the end (name trimmed), or the rule its name breaks (M10). */
export function addPreset(presets: readonly Preset[], preset: Preset): PresetResult {
  const rule = checkPresetName(preset.name, presets);
  if (rule) return { ok: false, rule };
  return { ok: true, presets: [...presets, { ...preset, name: preset.name.trim() }] };
}

/** The list without the preset called `name`, default ones included (M11). */
export function removePreset(presets: readonly Preset[], name: string): Preset[] {
  return presets.filter((p) => p.name !== name);
}

/**
 * The list with the default presets that are missing added back at the end (M11b). A default is
 * missing when no preset has its name (case and spaces around it ignored), so a user preset with a
 * default's name is kept and never duplicated.
 */
export function restoreDefaultPresets(presets: readonly Preset[]): Preset[] {
  const missing = DEFAULT_PRESETS.filter((d) => checkPresetName(d.name, presets) === null);
  return [...presets, ...missing];
}

const sameSize = (p: PresetSize, size: PresetSize) =>
  p.width === size.width && p.height === size.height && p.unit === size.unit && p.dpi === size.dpi;

/**
 * The preset the picker shows as picked: one with exactly this size, unit and DPI.
 * `preferred` (the preset just picked or saved) wins while its values still match; otherwise the first match.
 */
export function matchingPreset(presets: readonly Preset[], size: PresetSize, preferred?: string): Preset | undefined {
  const named = presets.find((p) => p.name === preferred);
  if (named && sameSize(named, size)) return named;
  return presets.find((p) => sameSize(p, size));
}
