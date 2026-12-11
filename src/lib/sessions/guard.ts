/**
 * The access rules of `access.ts` with the app's config and storage, for routes and server actions
 * (spec M91, M92, M95). Server only.
 */
import { config } from "@/lib/config";
import { storage, StorageError } from "@/lib/storage";
import { canReachProject, localModeOnly } from "./access";

/** Whether the project `name` can be reached now (M95): in the hosted mode, an alive session's only. */
export function projectReachable(name: string): Promise<boolean> {
  return canReachProject(storage, name, config.appMode, { sessionHours: config.sessionHours });
}

/** Throws `StorageError` `not-found` when the project `name` can't be reached (M95). */
export async function assertProjectReachable(name: string): Promise<void> {
  if (!(await projectReachable(name))) throw new StorageError("not-found", "Project not found");
}

/** Throws in the hosted mode: the feature is switched off there (M91, M92). */
export function assertLocalMode(): void {
  localModeOnly(config.appMode);
}
