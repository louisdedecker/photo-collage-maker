/**
 * Which actions of the project screen have failed (store flags). In the hosted mode a failure may
 * mean the session is gone (M86): the page is refreshed then, and shows the gone page (M90).
 */
import type { ProjectState } from "./project-store";

/** The store's `…Failed` flags: one per action that talks to the server. */
export const FAILURE_FLAGS = [
  "importFailed",
  "rearrangeFailed",
  "addFailed",
  "takeOutFailed",
  "undoFailed",
  "removeFailed",
  "swapFailed",
  "cropFailed",
  "settingsFailed",
  "exportFailed",
] as const satisfies readonly (keyof ProjectState)[];

/** True when any action of the screen has failed. */
export function actionFailed(state: ProjectState): boolean {
  return FAILURE_FLAGS.some((flag) => state[flag]);
}
