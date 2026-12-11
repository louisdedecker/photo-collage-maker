import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createStorage, type Storage } from "@/lib/storage";
import {
  countAliveSessions,
  createSession,
  deleteSession,
  expiredSessions,
  findSession,
  isSessionId,
  SESSION_SETTINGS,
} from "./index";

let root: string;
let storage: Storage;

const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;
const start = new Date("2026-12-11T10:00:00.000Z");
const at = (ms: number) => new Date(start.getTime() + ms);
const hours = 4;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "collage-sessions-"));
  storage = createStorage(root);
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("isSessionId", () => {
  it("takes a UUID as crypto.randomUUID() makes it", () => {
    expect(isSessionId(crypto.randomUUID())).toBe(true);
    expect(isSessionId("0b7f4c6e-3a1d-4f2b-9c8e-5d6a7b8c9d0e")).toBe(true);
  });

  it("refuses anything else", () => {
    for (const id of ["", "abc", "presets.json", "../x", "0B7F4C6E-3A1D-4F2B-9C8E-5D6A7B8C9D0E", " 0b7f4c6e-3a1d-4f2b-9c8e-5d6a7b8c9d0e", "0b7f4c6e-3a1d-4f2b-9c8e-5d6a7b8c9d0e/..", "0b7f4c6e3a1d4f2b9c8e5d6a7b8c9d0e"]) {
      expect(isSessionId(id), id).toBe(false);
    }
  });
});

describe("createSession (M82)", () => {
  it("creates the session's folder with session.json and the collage with the default settings", async () => {
    const session = await createSession(storage, { now: start, sessionHours: hours });
    expect(isSessionId(session.id)).toBe(true);
    expect(session.createdAt).toEqual(start);
    expect(session.expiresAt).toEqual(at(4 * HOUR));
    expect((await readdir(join(root, session.id))).sort()).toEqual(["exports", "session.json", "settings.json", "sources", "thumbnails"]);
    expect(await storage.readSession(session.id)).toEqual({ createdAt: start.toISOString() });
    expect(await storage.readSettings(session.id)).toEqual({ ...SESSION_SETTINGS, name: session.id });
  });

  it("uses Puzzle landscape, 64 × 48 cm, 300 dpi, Pinwheel, by file name", () => {
    expect(SESSION_SETTINGS).toEqual({ width: 64, height: 48, unit: "cm", dpi: 300, layoutSystem: "pinwheel", order: "filename" });
  });

  it("gives each session its own ID", async () => {
    const a = await createSession(storage, { now: start, sessionHours: hours });
    const b = await createSession(storage, { now: start, sessionHours: hours });
    expect(a.id).not.toBe(b.id);
    expect((await storage.listProjects()).sort()).toEqual([a.id, b.id].sort());
  });

  it("does not create presets.json", async () => {
    await createSession(storage, { now: start, sessionHours: hours });
    expect(await readdir(root)).not.toContain("presets.json");
  });
});

describe("findSession (M86, M90)", () => {
  it("finds a session before its hours are up", async () => {
    const { id } = await createSession(storage, { now: start, sessionHours: hours });
    expect(await findSession(storage, id, { now: at(0), sessionHours: hours })).toEqual({ id, createdAt: start, expiresAt: at(4 * HOUR) });
    expect(await findSession(storage, id, { now: at(4 * HOUR - MINUTE), sessionHours: hours })).not.toBeNull();
  });

  it("a session is gone once its hours are up, even with its files still on disk", async () => {
    const { id } = await createSession(storage, { now: start, sessionHours: hours });
    expect(await findSession(storage, id, { now: at(4 * HOUR + MINUTE), sessionHours: hours })).toBeNull();
    expect(await findSession(storage, id, { now: at(4 * HOUR), sessionHours: hours })).toBeNull();
    expect(await readdir(root)).toContain(id);
  });

  it("follows SESSION_HOURS", async () => {
    const { id } = await createSession(storage, { now: start, sessionHours: 1 });
    expect(await findSession(storage, id, { now: at(HOUR - MINUTE), sessionHours: 1 })).not.toBeNull();
    expect(await findSession(storage, id, { now: at(HOUR + MINUTE), sessionHours: 1 })).toBeNull();
  });

  it("a malformed ID is gone, never an error", async () => {
    for (const id of ["abc", "", "../..", "presets.json", "%2e%2e"]) {
      expect(await findSession(storage, id, { now: start, sessionHours: hours }), id).toBeNull();
    }
  });

  it("an ID without a folder is gone", async () => {
    expect(await findSession(storage, crypto.randomUUID(), { now: start, sessionHours: hours })).toBeNull();
  });

  it("a folder without session.json, or with a broken one, is gone", async () => {
    const missing = crypto.randomUUID();
    await mkdir(join(root, missing));
    expect(await findSession(storage, missing, { now: start, sessionHours: hours })).toBeNull();
    const broken = crypto.randomUUID();
    await mkdir(join(root, broken));
    await writeFile(join(root, broken, "session.json"), "{ not json");
    expect(await findSession(storage, broken, { now: start, sessionHours: hours })).toBeNull();
  });

  it("an upper-case copy of an ID is gone", async () => {
    const { id } = await createSession(storage, { now: start, sessionHours: hours });
    expect(await findSession(storage, id.toUpperCase(), { now: start, sessionHours: hours })).toBeNull();
  });
});

describe("countAliveSessions (M83)", () => {
  it("counts sessions whose hours aren't up; expired ones with their folder still there don't count", async () => {
    await createSession(storage, { now: start, sessionHours: hours });
    await createSession(storage, { now: at(2 * HOUR), sessionHours: hours });
    await createSession(storage, { now: at(3 * HOUR), sessionHours: hours });
    expect(await countAliveSessions(storage, { now: at(3 * HOUR), sessionHours: hours })).toBe(3);
    expect(await countAliveSessions(storage, { now: at(4 * HOUR + MINUTE), sessionHours: hours })).toBe(2);
    expect(await readdir(root)).toHaveLength(3);
  });

  it("is 0 with no sessions folder content, and ignores folders that aren't sessions", async () => {
    expect(await countAliveSessions(storage, { now: start, sessionHours: hours })).toBe(0);
    await mkdir(join(root, "Holiday"));
    await mkdir(join(root, crypto.randomUUID()));
    expect(await countAliveSessions(storage, { now: start, sessionHours: hours })).toBe(0);
  });
});

describe("deleteSession (M89)", () => {
  it("removes the session's whole folder", async () => {
    const { id } = await createSession(storage, { now: start, sessionHours: hours });
    await writeFile(join(root, id, "sources", "a.jpg"), "x");
    const other = await createSession(storage, { now: start, sessionHours: hours });
    await deleteSession(storage, id);
    expect(await readdir(root)).toEqual([other.id]);
    expect(await findSession(storage, id, { now: start, sessionHours: hours })).toBeNull();
  });

  it("a session already gone, or a malformed ID, is fine and touches nothing", async () => {
    await mkdir(join(root, "Holiday"));
    await deleteSession(storage, crypto.randomUUID());
    await deleteSession(storage, "Holiday");
    await deleteSession(storage, "../x");
    expect(await readdir(root)).toEqual(["Holiday"]);
  });
});

describe("expiredSessions (M87)", () => {
  it("lists the sessions whose hours are up, oldest first", async () => {
    const old = await createSession(storage, { now: start, sessionHours: hours });
    const older = await createSession(storage, { now: at(-HOUR), sessionHours: hours });
    await createSession(storage, { now: at(3 * HOUR), sessionHours: hours });
    expect(await expiredSessions(storage, { now: at(4 * HOUR + MINUTE), sessionHours: hours })).toEqual([older.id, old.id]);
    expect(await expiredSessions(storage, { now: at(4 * HOUR - 2 * HOUR), sessionHours: hours })).toEqual([]);
  });

  it("lists session folders without a readable session.json, but never folders that aren't sessions", async () => {
    const missing = crypto.randomUUID();
    await mkdir(join(root, missing));
    const broken = crypto.randomUUID();
    await mkdir(join(root, broken));
    await writeFile(join(root, broken, "session.json"), JSON.stringify({ createdAt: "soon" }));
    await mkdir(join(root, "Holiday"));
    expect((await expiredSessions(storage, { now: start, sessionHours: hours })).sort()).toEqual([missing, broken].sort());
  });
});
