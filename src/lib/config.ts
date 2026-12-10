/**
 * App settings read from the environment (see `.env.example`).
 * Limits live here, never hard-coded elsewhere (spec §2 Limits in configuration).
 */
export type AppConfig = {
  /** Folder that holds one sub-folder per project, plus `presets.json`. */
  projectsDir: string;
  /** Max number of photos per project. */
  maxPhotos: number;
};

const DEFAULTS: AppConfig = {
  projectsDir: "./projects",
  maxPhotos: 100,
};

function positiveInteger(value: string | undefined): number | undefined {
  if (value === undefined || !/^\d+$/.test(value.trim())) return undefined;
  const n = Number(value);
  return n > 0 ? n : undefined;
}

export function readConfig(env: Record<string, string | undefined>): AppConfig {
  return {
    projectsDir: env.PROJECTS_DIR?.trim() || DEFAULTS.projectsDir,
    maxPhotos: positiveInteger(env.MAX_PHOTOS) ?? DEFAULTS.maxPhotos,
  };
}

export const config: AppConfig = readConfig(process.env);
