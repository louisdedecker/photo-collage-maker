/**
 * The app's mode (M80): `local` is the app with its project list; `hosted_single_session` is the
 * hosted mode, one collage per session, sessions deleted after `SESSION_HOURS` (M81–M101).
 */
export const APP_MODES = ["local", "hosted_single_session"] as const;
export type AppMode = (typeof APP_MODES)[number];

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
  /** Max pixels of one imported photo, in megapixels (1 MP = 1,000,000 px), read from its header; bigger photos are skipped (M70). */
  maxPhotoMp: number;
  /** Max size of the export, in megapixels (1 MP = 1,000,000 px); a bigger size is refused (M68). */
  maxExportMp: number;
  /** Free disk space to keep, in MB: an import or export that would leave less is refused (M75). */
  minFreeDiskMb: number;
  /** Max bytes of a project's photos (`sources/`) and exports, in MB: a drop that would go over is refused, and an export when the project is full (M76). */
  maxProjectMb: number;
  /** Open the layout prototype at `/prototype` in a production build (it is always open in dev). */
  allowPrototype: boolean;
  /** `local` (default, also when missing or unknown) or `hosted_single_session` (M80). */
  appMode: AppMode;
  /** Hosted mode: hours a session lives after it was started; then it's gone (M86). */
  sessionHours: number;
  /** Hosted mode: max sessions alive at the same time (M83). */
  maxSessions: number;
  /** Hosted mode: the contact address shown in the footer and on the legal page; empty: not shown (M98). */
  contactEmail: string;
  /** Hosted mode: address of the Umami tracker script; empty: no analytics (M99). */
  umamiScriptUrl: string;
  /** Hosted mode: the site's ID in Umami; empty: no analytics (M99). */
  umamiWebsiteId: string;
  /** The source code's address, linked in the footer; empty (or not http / https): no link. */
  repositoryUrl: string;
};

const DEFAULTS: AppConfig = {
  projectsDir: "./projects",
  maxPhotos: 100,
  maxPhotoMb: 10,
  maxPhotoMp: 100,
  // The default puzzle, 64 × 48 cm at 300 dpi = 7,559 × 5,669 px (42.85 MP), fits.
  maxExportMp: 43,
  minFreeDiskMb: 1000,
  maxProjectMb: 1500,
  allowPrototype: false,
  appMode: "local",
  sessionHours: 4,
  maxSessions: 20,
  contactEmail: "",
  umamiScriptUrl: "",
  umamiWebsiteId: "",
  repositoryUrl: "",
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

/** An http or https address, else undefined (so no `javascript:` link ends up in the page). */
function webAddress(value: string | undefined): string | undefined {
  const v = value?.trim();
  if (!v) return undefined;
  try {
    const url = new URL(v);
    return url.protocol === "http:" || url.protocol === "https:" ? v : undefined;
  } catch {
    return undefined;
  }
}

/** A known mode, else `local` (M80: an unknown value is the local mode). */
function appMode(value: string | undefined): AppMode | undefined {
  const v = value?.trim();
  return APP_MODES.find((mode) => mode === v);
}

export function readConfig(env: Record<string, string | undefined>): AppConfig {
  return {
    projectsDir: env.PROJECTS_DIR?.trim() || DEFAULTS.projectsDir,
    maxPhotos: positiveInteger(env.MAX_PHOTOS) ?? DEFAULTS.maxPhotos,
    maxPhotoMb: positiveInteger(env.MAX_PHOTO_MB) ?? DEFAULTS.maxPhotoMb,
    maxPhotoMp: positiveInteger(env.MAX_PHOTO_MP) ?? DEFAULTS.maxPhotoMp,
    maxExportMp: positiveInteger(env.MAX_EXPORT_MP) ?? DEFAULTS.maxExportMp,
    minFreeDiskMb: positiveInteger(env.MIN_FREE_DISK_MB) ?? DEFAULTS.minFreeDiskMb,
    maxProjectMb: positiveInteger(env.MAX_PROJECT_MB) ?? DEFAULTS.maxProjectMb,
    allowPrototype: flag(env.ALLOW_PROTOTYPE) ?? DEFAULTS.allowPrototype,
    appMode: appMode(env.APP_MODE) ?? DEFAULTS.appMode,
    sessionHours: positiveInteger(env.SESSION_HOURS) ?? DEFAULTS.sessionHours,
    maxSessions: positiveInteger(env.MAX_SESSIONS) ?? DEFAULTS.maxSessions,
    contactEmail: env.CONTACT_EMAIL?.trim() ?? DEFAULTS.contactEmail,
    umamiScriptUrl: env.UMAMI_SCRIPT_URL?.trim() ?? DEFAULTS.umamiScriptUrl,
    umamiWebsiteId: env.UMAMI_WEBSITE_ID?.trim() ?? DEFAULTS.umamiWebsiteId,
    repositoryUrl: webAddress(env.REPOSITORY_URL) ?? DEFAULTS.repositoryUrl,
  };
}

export const config: AppConfig = readConfig(process.env);
