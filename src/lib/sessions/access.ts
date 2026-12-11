/**
 * Who may reach what in each mode (spec M91, M92, M95, §2 Switched off means refused). Hosted mode:
 * a project is reached only through an alive session, whose ID is the project's name; the features
 * switched off in that mode are refused by the server. Server only: all file access goes through storage.
 */
import type { AppMode } from "@/lib/config";
import { DEFAULT_PRESETS, type Preset, type Storage } from "@/lib/storage";
import { findSession, type SessionClock } from "./index";

/**
 * Whether routes and actions may work on the project `name` (M95). Local mode: always (storage then
 * answers `not-found` for an unknown project). Hosted mode: only an alive session's project, so an
 * expired session whose folder is still on disk is out of reach (M86).
 */
export async function canReachProject(storage: Storage, name: string, mode: AppMode, clock: SessionClock): Promise<boolean> {
  if (mode === "local") return true;
  return (await findSession(storage, name, clock)) !== null;
}

/** Throws in the hosted mode: for a feature switched off there (M91, M92), refused by the server. */
export function localModeOnly(mode: AppMode): void {
  if (mode !== "local") throw new Error("Not found");
}

/**
 * The presets the settings form offers (M9, M92). Local mode: the shared `presets.json`. Hosted mode:
 * the two built-in puzzle presets; `presets.json` is never read or written, so no file is shared
 * between sessions (§5 Data).
 */
export async function presetsFor(storage: Storage, mode: AppMode): Promise<readonly Preset[]> {
  return mode === "local" ? storage.readPresets() : DEFAULT_PRESETS;
}
