"use server";

/**
 * Server actions for the sessions of the hosted mode: [Start a collage] on the start page (spec
 * M81–M83) and [Delete now] on the project screen (M89). Switched off in the local mode: refused by
 * the server, not only hidden (§2).
 */
import { redirect } from "next/navigation";
import { config } from "@/lib/config";
import { storage } from "@/lib/storage";
import { deleteSession } from "@/lib/sessions";
import { startSession as start } from "@/lib/sessions/start";

/** What the start page shows after a click: `busy` → "The site is busy. Try again later." */
export type StartState = { busy: boolean };

/**
 * Starts a session and opens its address `/s/<sessionId>` (M82); answers `busy` and creates nothing
 * when `MAX_SESSIONS` sessions are alive or the disk is low (M83, M75). Refused in the local mode.
 */
export async function startSession(previous: StartState): Promise<StartState> {
  void previous; // useActionState passes the last state; a new click starts afresh
  if (config.appMode !== "hosted_single_session") throw new Error("Not found");
  const result = await start(
    storage,
    { maxSessions: config.maxSessions, minFreeDiskMb: config.minFreeDiskMb },
    { sessionHours: config.sessionHours },
  );
  if (!result.ok) return { busy: true };
  redirect(`/s/${result.session.id}`);
}

/**
 * [Delete now], confirmed (M89): deletes the session's whole folder at once, then opens the start
 * page with "Your collage and photos were deleted." The address is the key: whoever has it may
 * delete it. A session already gone, or a malformed ID, deletes nothing. Refused in the local mode.
 */
export async function deleteSessionNow(sessionId: string): Promise<void> {
  if (typeof sessionId !== "string") throw new TypeError("sessionId must be a string");
  if (config.appMode !== "hosted_single_session") throw new Error("Not found");
  await deleteSession(storage, sessionId);
  redirect("/?deleted");
}
