"use server";

/**
 * Server action for the start page of the hosted mode (spec M81–M83): [Start a collage].
 * Switched off in the local mode: refused by the server, not only hidden (§2).
 */
import { redirect } from "next/navigation";
import { config } from "@/lib/config";
import { storage } from "@/lib/storage";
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
