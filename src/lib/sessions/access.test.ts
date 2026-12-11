import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createStorage, type Storage } from "@/lib/storage";
import { canReachProject, localModeOnly } from "./access";
import { createSession } from "./index";

let root: string;
let storage: Storage;

const HOUR = 60 * 60 * 1000;
const clock = { sessionHours: 4 };

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "collage-access-"));
  storage = createStorage(root);
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("canReachProject (M95)", () => {
  it("local mode: every project name can be reached (storage answers for unknown ones)", async () => {
    expect(await canReachProject(storage, "Trip", "local", clock)).toBe(true);
  });

  it("hosted mode: an alive session's project only", async () => {
    const alive = await createSession(storage, clock);
    expect(await canReachProject(storage, alive.id, "hosted_single_session", clock)).toBe(true);
  });

  it("hosted mode: an expired session, whose folder is still there, can't be reached", async () => {
    const expired = await createSession(storage, { ...clock, now: new Date(Date.now() - 5 * HOUR) });
    expect(await canReachProject(storage, expired.id, "hosted_single_session", clock)).toBe(false);
  });

  it("hosted mode: an unknown or malformed ID, or a plain project, can't be reached", async () => {
    await storage.createProject({ name: "Trip", width: 64, height: 48, unit: "cm", dpi: 300, layoutSystem: "pinwheel", order: "filename" });
    for (const name of [crypto.randomUUID(), "abc", "Trip", "../x", ""]) {
      expect(await canReachProject(storage, name, "hosted_single_session", clock)).toBe(false);
    }
  });
});

describe("localModeOnly (M91, M92, §2 Switched off means refused)", () => {
  it("passes in the local mode", () => {
    expect(() => localModeOnly("local")).not.toThrow();
  });

  it("refuses in the hosted mode", () => {
    expect(() => localModeOnly("hosted_single_session")).toThrow();
  });
});
