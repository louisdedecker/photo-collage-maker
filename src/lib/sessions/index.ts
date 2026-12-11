/**
 * Sessions of the hosted mode (spec M80, M82, M86, M95, §5 Data, §6 Hosted mode): one collage per
 * session, in `PROJECTS_DIR/<sessionId>/`, the project named after its session ID, so storage,
 * arrange, import and export work on it unchanged. `session.json` holds the creation time; a session
 * is gone once its `SESSION_HOURS` are up, even while its folder is still on disk. Server only: all
 * file access goes through storage.
 */
import { randomUUID } from "node:crypto";
import { DEFAULT_PRESETS, StorageError, type Settings, type Storage } from "@/lib/storage";

/** A session that is alive: its ID, when it was started and when it's gone. */
export type Session = { id: string; createdAt: Date; expiresAt: Date };

/** How long sessions live (`SESSION_HOURS`), and the time to judge them at (now by default). */
export type SessionClock = { sessionHours: number; now?: Date };

const HOUR_MS = 60 * 60 * 1000;

/** The form `crypto.randomUUID()` gives: lower-case hex, version 4. */
const SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** True for a well-formed session ID; anything else is never looked up on disk (M90, M95). */
export function isSessionId(id: string): boolean {
  return SESSION_ID.test(id);
}

const [puzzleLandscape] = DEFAULT_PRESETS;

/** A new session's collage (M82): "Puzzle landscape" 64 × 48 cm, 300 dpi, Pinwheel, by file name. */
export const SESSION_SETTINGS: Omit<Settings, "name"> = {
  width: puzzleLandscape.width,
  height: puzzleLandscape.height,
  unit: puzzleLandscape.unit,
  dpi: puzzleLandscape.dpi,
  layoutSystem: "pinwheel",
  order: "filename",
};

function session(id: string, createdAt: Date, sessionHours: number): Session {
  return { id, createdAt, expiresAt: new Date(createdAt.getTime() + sessionHours * HOUR_MS) };
}

/** Starts a session (M82): a random ID, its `session.json` and its collage with the default settings. */
export async function createSession(storage: Storage, clock: SessionClock): Promise<Session> {
  const id = randomUUID();
  const createdAt = clock.now ?? new Date();
  const result = await storage.createProject({ ...SESSION_SETTINGS, name: id }, { session: { createdAt: createdAt.toISOString() } });
  if (!result.ok) throw new Error(`Could not create a session folder (${result.rule})`);
  return session(id, createdAt, clock.sessionHours);
}

/** The session's creation time, or null when its folder or `session.json` is missing or unreadable. */
async function createdAt(storage: Storage, id: string): Promise<Date | null> {
  try {
    const file = await storage.readSession(id);
    return file ? new Date(file.createdAt) : null;
  } catch (error) {
    if (error instanceof StorageError) return null;
    throw error;
  }
}

/**
 * The session with this ID while it's alive (M86); null when it's gone: a malformed ID, no folder,
 * no readable `session.json`, or its hours are up (from that very moment).
 */
export async function findSession(storage: Storage, id: string, clock: SessionClock): Promise<Session | null> {
  if (!isSessionId(id)) return null;
  const created = await createdAt(storage, id);
  if (!created) return null;
  const found = session(id, created, clock.sessionHours);
  return (clock.now ?? new Date()) < found.expiresAt ? found : null;
}

/** Every session folder (well-formed IDs only) with its creation time, null when unreadable. */
async function allSessions(storage: Storage): Promise<{ id: string; createdAt: Date | null }[]> {
  const ids = (await storage.listProjects()).filter(isSessionId);
  return Promise.all(ids.map(async (id) => ({ id, createdAt: await createdAt(storage, id) })));
}

function alive(created: Date | null, clock: SessionClock, now: Date): boolean {
  return created !== null && now.getTime() < created.getTime() + clock.sessionHours * HOUR_MS;
}

/** Sessions alive now (M83, §6): an expired session doesn't count, even before its folder is deleted. */
export async function countAliveSessions(storage: Storage, clock: SessionClock): Promise<number> {
  const now = clock.now ?? new Date();
  return (await allSessions(storage)).filter((s) => alive(s.createdAt, clock, now)).length;
}

/**
 * IDs of the session folders to delete (M87), oldest first: their hours are up, or their
 * `session.json` is missing or unreadable (such a session can never be opened). Folders whose name
 * isn't a session ID are never listed.
 */
export async function expiredSessions(storage: Storage, clock: SessionClock): Promise<string[]> {
  const now = clock.now ?? new Date();
  return (await allSessions(storage))
    .filter((s) => !alive(s.createdAt, clock, now))
    .sort((a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0))
    .map((s) => s.id);
}

/** Deletes a session's whole folder (M87, M89). A session already gone, or a malformed ID, is fine. */
export async function deleteSession(storage: Storage, id: string): Promise<void> {
  if (!isSessionId(id)) return;
  try {
    await storage.deleteProject(id);
  } catch (error) {
    if (error instanceof StorageError && error.kind === "not-found") return;
    throw error;
  }
}
