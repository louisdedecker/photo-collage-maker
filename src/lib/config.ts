/**
 * App settings read from the environment (see `.env.example`).
 * Limits live here, never hard-coded elsewhere (spec §2 Limits in configuration).
 */
export type AppConfig = {
  /** Folder that holds one sub-folder per project, plus `presets.json`. */
  projectsDir: string;
  /** Max number of photos per project. */
  maxPhotos: number;
  /** Max size of one imported photo file, in MB (1 MB = 1,000,000 bytes); bigger files are skipped (M18b). */
  maxPhotoMb: number;
  /** Open the layout prototype at `/prototype` in a production build (it is always open in dev). */
  allowPrototype: boolean;
};

const DEFAULTS: AppConfig = {
  projectsDir: "./projects",
  maxPhotos: 100,
  maxPhotoMb: 10,
  allowPrototype: false,
};

function positiveInteger(value: string | undefined): number | undefined {
  if (value === undefined || !/^\d+$/.test(value.trim())) return undefined;
  const n = Number(value);
  return n > 0 ? n : undefined;
}

function flag(value: string | undefined): boolean | undefined {
  const v = value?.trim().toLowerCase();
  if (v === "true" || v === "1" || v === "yes") return true;
  if (v === "false" || v === "0" || v === "no") return false;
  return undefined;
}

export function readConfig(env: Record<string, string | undefined>): AppConfig {
  return {
    projectsDir: env.PROJECTS_DIR?.trim() || DEFAULTS.projectsDir,
    maxPhotos: positiveInteger(env.MAX_PHOTOS) ?? DEFAULTS.maxPhotos,
    maxPhotoMb: positiveInteger(env.MAX_PHOTO_MB) ?? DEFAULTS.maxPhotoMb,
    allowPrototype: flag(env.ALLOW_PROTOTYPE) ?? DEFAULTS.allowPrototype,
  };
}

export const config: AppConfig = readConfig(process.env);
