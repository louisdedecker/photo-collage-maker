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
