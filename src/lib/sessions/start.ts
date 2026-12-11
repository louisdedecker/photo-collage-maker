/**
 * [Start a collage] on the start page (spec M82, M83, §6 Hosted mode, start): a new session, unless
 * `MAX_SESSIONS` sessions are alive or the disk-space guard (M75) trips; then nothing is created.
 * Server only: all file access goes through storage.
 */
import { enoughDiskSpace, type Storage } from "@/lib/storage";
import { sharedSlot } from "@/lib/queue";
import { countAliveSessions, createSession, type Session, type SessionClock } from "./index";

/** `MAX_SESSIONS` and `MIN_FREE_DISK_MB`. */
export type StartLimits = { maxSessions: number; minFreeDiskMb: number };

/** The new session, or `busy`: the site is full or the disk is low ("The site is busy. Try again later."). */
export type StartResult = { ok: true; session: Session } | { ok: false; reason: "busy" };

/** Starts a session (M82) within the limits (M83). Starts run one at a time, so the cap holds. */
export function startSession(storage: Storage, limits: StartLimits, clock: SessionClock): Promise<StartResult> {
  return sharedSlot("start-session").run(async (): Promise<StartResult> => {
    // A session's own files (session.json, settings.json) are a few hundred bytes: count none.
    if (!enoughDiskSpace(await storage.freeSpace(), 0, limits.minFreeDiskMb)) return { ok: false, reason: "busy" };
    if ((await countAliveSessions(storage, clock)) >= limits.maxSessions) return { ok: false, reason: "busy" };
    return { ok: true, session: await createSession(storage, clock) };
  });
}
