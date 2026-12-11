/**
 * Cleanup of expired sessions (spec M86, M87): the server deletes the folders of sessions whose
 * `SESSION_HOURS` are up once when it starts (sessions that expired while it was down), then every
 * 15 minutes, from `src/instrumentation.ts`. No cron job. Server only: all file access goes through
 * storage.
 */
import { sharedSlot } from "@/lib/queue";
import type { Storage } from "@/lib/storage";
import { deleteSession, expiredSessions, type SessionClock } from "./index";

/** How often expired sessions are swept (M87). */
export const CLEANUP_INTERVAL_MS = 15 * 60 * 1000;

/** Where failures go (the server log by default). */
export type CleanupLog = { log: (message: string, error: unknown) => void };

const serverLog: CleanupLog = { log: (message, error) => console.error(message, error) };

/**
 * Deletes every expired session's folder (M87) and answers the IDs deleted. A folder already gone
 * (e.g. [Delete now] meanwhile) is fine; a folder that can't be deleted is logged and the sweep goes
 * on with the others (the next sweep tries it again).
 */
export async function sweepExpiredSessions(storage: Storage, clock: SessionClock, { log }: CleanupLog = serverLog): Promise<string[]> {
  // Listed in the start slot: a session being started has its folder before its `session.json`,
  // and would otherwise be taken for a broken one.
  const expired = await sharedSlot("start-session").run(() => expiredSessions(storage, clock));
  const deleted: string[] = [];
  for (const id of expired) {
    try {
      await deleteSession(storage, id);
      deleted.push(id);
    } catch (error) {
      log(`Could not delete the expired session ${id}`, error);
    }
  }
  return deleted;
}

/**
 * Runs `sweep` once now (awaited, so it's done before the server takes requests), then every
 * `CLEANUP_INTERVAL_MS`. A failed sweep is logged and the next one still runs; a sweep still busy
 * when the next is due makes it skip that turn. Answers a function that stops the timer.
 */
export async function startCleanup(sweep: () => Promise<unknown>, { log }: CleanupLog = serverLog): Promise<() => void> {
  let busy = false;
  const run = async () => {
    if (busy) return;
    busy = true;
    try {
      await sweep();
    } catch (error) {
      log("Cleanup of expired sessions failed", error);
    } finally {
      busy = false;
    }
  };
  await run();
  const timer = setInterval(run, CLEANUP_INTERVAL_MS);
  // The timer alone never keeps the process alive.
  timer.unref?.();
  return () => clearInterval(timer);
}
