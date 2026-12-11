import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createStorage, type Storage } from "@/lib/storage";
import { CLEANUP_INTERVAL_MS, startCleanup, sweepExpiredSessions } from "./cleanup";
import { createSession, deleteSession } from "./index";

let root: string;
let storage: Storage;

const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;
const hours = 4;
const now = new Date("2026-12-11T15:00:00.000Z");
const clock = { sessionHours: hours, now };
const ago = (ms: number) => ({ sessionHours: hours, now: new Date(now.getTime() - ms) });
const quiet = { log: () => {} };

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "collage-cleanup-"));
  storage = createStorage(root);
});

afterEach(async () => {
  vi.useRealTimers();
  await rm(root, { recursive: true, force: true });
});

describe("sweepExpiredSessions (M87)", () => {
  it("deletes the expired sessions' folders only", async () => {
    const expired = await createSession(storage, ago(5 * HOUR));
    const justExpired = await createSession(storage, ago(4 * HOUR + MINUTE));
    const alive = await createSession(storage, ago(4 * HOUR - MINUTE));
    const fresh = await createSession(storage, clock);
    await mkdir(join(root, "Holiday"));

    expect((await sweepExpiredSessions(storage, clock, quiet)).sort()).toEqual([expired.id, justExpired.id].sort());
    expect((await readdir(root)).sort()).toEqual([alive.id, fresh.id, "Holiday"].sort());
  });

  it("nothing expired: deletes nothing", async () => {
    const alive = await createSession(storage, clock);
    expect(await sweepExpiredSessions(storage, clock, quiet)).toEqual([]);
    expect(await readdir(root)).toEqual([alive.id]);
  });

  it("keeps going when a folder is deleted meanwhile (e.g. by [Delete now])", async () => {
    const [a, b, c] = [await createSession(storage, ago(7 * HOUR)), await createSession(storage, ago(6 * HOUR)), await createSession(storage, ago(5 * HOUR))];
    const racing: Storage = {
      ...storage,
      // [Delete now] on `a` lands between the listing and the sweep's own delete.
      deleteProject: async (name) => {
        if (name === a.id) await deleteSession(storage, a.id);
        return storage.deleteProject(name);
      },
    };
    expect((await sweepExpiredSessions(racing, clock, quiet)).sort()).toEqual([a.id, b.id, c.id].sort());
    expect(await readdir(root)).toEqual([]);
  });

  it("a sweep and [Delete now] on the same session at once both end well", async () => {
    const { id } = await createSession(storage, ago(5 * HOUR));
    await Promise.all([sweepExpiredSessions(storage, clock, quiet), deleteSession(storage, id), sweepExpiredSessions(storage, clock, quiet)]);
    expect(await readdir(root)).toEqual([]);
  });

  it("a session that can't be deleted is logged; the others are still deleted", async () => {
    const [a, b] = [await createSession(storage, ago(6 * HOUR)), await createSession(storage, ago(5 * HOUR))];
    const log = vi.fn();
    const failing: Storage = {
      ...storage,
      deleteProject: async (name) => {
        if (name === a.id) throw new Error("disk says no");
        return storage.deleteProject(name);
      },
    };
    expect(await sweepExpiredSessions(failing, clock, { log })).toEqual([b.id]);
    expect(await readdir(root)).toEqual([a.id]);
    expect(log).toHaveBeenCalledOnce();
  });
});

describe("startCleanup (M87)", () => {
  it("sweeps once at start, then every 15 minutes", async () => {
    vi.useFakeTimers();
    const sweep = vi.fn(async () => {});
    const stop = await startCleanup(sweep, quiet);
    expect(sweep).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(CLEANUP_INTERVAL_MS - 1);
    expect(sweep).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(sweep).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(CLEANUP_INTERVAL_MS);
    expect(sweep).toHaveBeenCalledTimes(3);
    stop();
    await vi.advanceTimersByTimeAsync(CLEANUP_INTERVAL_MS * 2);
    expect(sweep).toHaveBeenCalledTimes(3);
    expect(CLEANUP_INTERVAL_MS).toBe(15 * MINUTE);
  });

  it("a failed sweep is logged and doesn't stop the next ones, at start neither", async () => {
    vi.useFakeTimers();
    const log = vi.fn();
    const sweep = vi.fn(async () => {
      throw new Error("boom");
    });
    const stop = await startCleanup(sweep, { log });
    await vi.advanceTimersByTimeAsync(CLEANUP_INTERVAL_MS);
    expect(sweep).toHaveBeenCalledTimes(2);
    expect(log).toHaveBeenCalledTimes(2);
    stop();
  });

  it("a sweep still running when the next one is due: the next one is skipped, never two at once", async () => {
    vi.useFakeTimers();
    let running = 0;
    let most = 0;
    const sweep = vi.fn(async () => {
      most = Math.max(most, ++running);
      await new Promise((resolve) => setTimeout(resolve, CLEANUP_INTERVAL_MS * 1.5));
      running--;
    });
    const started = startCleanup(sweep, quiet);
    await vi.advanceTimersByTimeAsync(CLEANUP_INTERVAL_MS * 1.5);
    const stop = await started;
    await vi.advanceTimersByTimeAsync(CLEANUP_INTERVAL_MS * 4);
    expect(most).toBe(1);
    stop();
  });
});
