/**
 * Project name rules (spec M3, M4). Pure: no file access, so forms can use it too.
 * The folder name is the project name.
 */

/** Which rule a name breaks. */
export type NameRule = "required" | "unique" | "forbidden";

/** Characters a project name may not contain (they can't be in a folder name everywhere). */
export const FORBIDDEN_NAME_CHARS = ["/", "\\", ":", "*", "?", '"', "<", ">", "|"] as const;

/** The shared presets file sits next to the project folders, so no project may take its name. */
export const PRESETS_FILE = "presets.json";

/**
 * The first rule `name` breaks, or null when it's fine. Spaces around the name are ignored.
 * Names are compared case-insensitively (macOS folders ignore case).
 * `current`: when renaming, the project's own name, which doesn't count as taken.
 */
export function checkProjectName(name: string, existing: readonly string[], current?: string): NameRule | null {
  const trimmed = name.trim();
  if (trimmed === "") return "required";
  // A leading dot would make a hidden folder ('.', '..' aren't folder names at all).
  if (FORBIDDEN_NAME_CHARS.some((c) => trimmed.includes(c)) || trimmed.startsWith(".")) return "forbidden";
  const lower = trimmed.toLowerCase();
  if (lower === PRESETS_FILE) return "unique";
  if (existing.some((other) => other !== current && other.toLowerCase() === lower)) return "unique";
  return null;
}
