import { mkdtemp, readdir, rm } from "node:fs/promises";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createStorage, type Storage } from "@/lib/storage";
import { createSession, findSession } from "./index";
import { startSession, type StartLimits } from "./start";

let root: string;
let storage: Storage;

const now = new Date("2026-12-11T10:00:00.000Z");
const clock = { now, sessionHours: 4 };
const GB = 1_000_000_000;
const limits: StartLimits = { maxSessions: 20, minFreeDiskMb: 1000 };

/** Storage with this much free disk space. */
const withFreeSpace = (bytes: number): Storage => ({ ...storage, freeSpace: async () => bytes });

async function startedSessions(count: number) {
  for (let i = 0; i < count; i++) await createSession(storage, clock);
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "collage-start-"));
  storage = createStorage(root);
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("startSession (M82, M83)", () => {
  it("starts a session that findSession then finds", async () => {
    const result = await startSession(withFreeSpace(10 * GB), limits, clock);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(await findSession(storage, result.session.id, clock)).toEqual(result.session);
  });

  it("starts one with 19 sessions alive: there is room for the 20th", async () => {
    await startedSessions(19);
    expect((await startSession(withFreeSpace(10 * GB), limits, clock)).ok).toBe(true);
    expect(await readdir(root)).toHaveLength(20);
  });

  it.each([20, 21])("refuses with %i sessions alive, and creates nothing", async (alive) => {
    await startedSessions(alive);
    expect(await startSession(withFreeSpace(10 * GB), limits, clock)).toEqual({ ok: false, reason: "busy" });
    expect(await readdir(root)).toHaveLength(alive);
  });

  it("doesn't count expired sessions whose folders are still there", async () => {
    for (let i = 0; i < 20; i++) await createSession(storage, { now: new Date(now.getTime() - 5 * 3600_000), sessionHours: 4 });
    expect((await startSession(withFreeSpace(10 * GB), limits, clock)).ok).toBe(true);
  });

  it("follows MAX_SESSIONS", async () => {
    await startedSessions(1);
    expect(await startSession(withFreeSpace(10 * GB), { ...limits, maxSessions: 1 }, clock)).toEqual({ ok: false, reason: "busy" });
  });

  it("refuses when the disk-space guard trips (M75), and creates nothing", async () => {
    expect(await startSession(withFreeSpace(999_999_999), limits, clock)).toEqual({ ok: false, reason: "busy" });
    expect(await readdir(root)).toEqual([]);
    expect((await startSession(withFreeSpace(1000_000_000), limits, clock)).ok).toBe(true);
  });

  it("two starts at the same time never go over the cap", async () => {
    await startedSessions(19);
    const results = await Promise.all([1, 2, 3].map(() => startSession(withFreeSpace(10 * GB), limits, clock)));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await readdir(root)).toHaveLength(20);
  });
});
