import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const redirect = vi.fn();
vi.mock("next/navigation", () => ({ redirect }));

let root: string;

/** The action module with this environment (the config is read when the module loads). */
async function actions(env: Record<string, string>) {
  vi.resetModules();
  vi.stubEnv("PROJECTS_DIR", root);
  vi.stubEnv("MIN_FREE_DISK_MB", "1");
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  return import("./sessions");
}

beforeEach(async () => {
  redirect.mockClear();
  root = await mkdtemp(join(tmpdir(), "collage-start-action-"));
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

describe("startSession (M82, M83)", () => {
  it("creates a session and opens /s/<sessionId>", async () => {
    const { startSession } = await actions({ APP_MODE: "hosted_single_session" });
    await startSession({ busy: false });
    const [id] = await readdir(root);
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(redirect).toHaveBeenCalledWith(`/s/${id}`);
  });

  it("answers busy and creates nothing over MAX_SESSIONS", async () => {
    const { startSession } = await actions({ APP_MODE: "hosted_single_session", MAX_SESSIONS: "1" });
    await startSession({ busy: false });
    redirect.mockClear();
    expect(await startSession({ busy: false })).toEqual({ busy: true });
    expect(redirect).not.toHaveBeenCalled();
    expect(await readdir(root)).toHaveLength(1);
  });

  it("is refused in the local mode (M80, switched off means refused)", async () => {
    const { startSession } = await actions({ APP_MODE: "local" });
    await expect(startSession({ busy: false })).rejects.toThrow();
    expect(await readdir(root)).toEqual([]);
  });
});

describe("deleteSessionNow (M89)", () => {
  /** Starts `count` sessions; their IDs. */
  async function start(startSession: (s: { busy: boolean }) => Promise<unknown>, count: number) {
    for (let i = 0; i < count; i++) await startSession({ busy: false });
    redirect.mockClear();
    return readdir(root);
  }

  it("deletes its own session's folder only, then opens the start page with the message", async () => {
    const { startSession, deleteSessionNow } = await actions({ APP_MODE: "hosted_single_session" });
    const [mine, other] = await start(startSession, 2);
    await deleteSessionNow(mine);
    expect(await readdir(root)).toEqual([other]);
    expect(redirect).toHaveBeenCalledWith("/?deleted");
  });

  it("a session already gone, or a malformed ID, deletes nothing and still opens the start page", async () => {
    const { startSession, deleteSessionNow } = await actions({ APP_MODE: "hosted_single_session" });
    const ids = await start(startSession, 1);
    for (const id of [crypto.randomUUID(), "..", "abc", ""]) await deleteSessionNow(id);
    expect(await readdir(root)).toEqual(ids);
    expect(redirect).toHaveBeenCalledWith("/?deleted");
  });

  it("is refused in the local mode (switched off means refused)", async () => {
    const { deleteSessionNow } = await actions({ APP_MODE: "local" });
    const { mkdir } = await import("node:fs/promises");
    const id = crypto.randomUUID();
    await mkdir(join(root, id));
    await expect(deleteSessionNow(id)).rejects.toThrow();
    expect(await readdir(root)).toEqual([id]);
  });

  it("refuses a value that isn't a string", async () => {
    const { deleteSessionNow } = await actions({ APP_MODE: "hosted_single_session" });
    await expect(deleteSessionNow(42 as unknown as string)).rejects.toThrow(TypeError);
  });
});
