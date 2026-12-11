/**
 * Storage layer: the only module that touches the disk (spec §2 Files, not a database).
 * Rooted at `config.projectsDir`, so it can be swapped for cloud storage later.
 * Server only. Forms that need the name rules import `@/lib/storage/names` (no file access).
 */
import { config } from "@/lib/config";
import { createStorage } from "./storage";

export { checkProjectName, FORBIDDEN_NAME_CHARS, type NameRule } from "./names";
export { checkPresetName, matchingPreset, type PresetResult, type PresetRule, type PresetSize } from "./presets";
export { enoughDiskSpace } from "./space";
export { UNITS, type Preset, type SessionFile, type Settings, type Unit } from "./schemas";
export {
  createStorage,
  DEFAULT_PRESET,
  DEFAULT_PRESETS,
  PROJECT_FOLDERS,
  StorageError,
  type NameResult,
  type PhotoFiles,
  type Storage,
  type StorageErrorKind,
} from "./storage";

/** The app's storage, rooted at `PROJECTS_DIR`. */
export const storage = createStorage(config.projectsDir);
