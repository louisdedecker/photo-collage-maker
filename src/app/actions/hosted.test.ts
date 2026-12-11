/**
 * Server actions in the hosted mode (spec M91, M92, M95, §2 Switched off means refused): the project
 * actions work on an alive session only; the local features are refused. Their local-mode behaviour
 * is tested in each action's own test file.
 */
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Settings, Storage } from "@/lib/storage";

const refresh = vi.fn();
vi.mock("next/cache", () => ({ refresh }));

const HOUR = 60 * 60 * 1000;
let root: string;

/** The modules with this environment (the config is read when they load). */
async function load(mode: "local" | "hosted_single_session") {
  vi.resetModules();
  vi.stubEnv("PROJECTS_DIR", root);
  vi.stubEnv("APP_MODE", mode);
  vi.stubEnv("SESSION_HOURS", "4");
  const { createStorage } = await import("@/lib/storage");
  const { createSession } = await import("@/lib/sessions");
  const storage: Storage = createStorage(root);
  const start = async (hoursAgo: number) => {
    const session = await createSession(storage, { sessionHours: 4, now: new Date(Date.now() - hoursAgo * HOUR) });
    for (let i = 1; i <= 3; i++) {
      await storage.savePhoto(session.id, { name: `IMG_${i}.jpg`, source: new Uint8Array([1]), thumbnail: new Uint8Array([1]), width: 4000, height: 3000 });
    }
    return session.id;
  };
  return {
    storage,
    start,
    arrange: await import("./arrange"),
    photos: await import("./photos"),
    settings: await import("./settings"),
    projects: await import("./projects"),
    presets: await import("./presets"),
  };
}

beforeEach(async () => {
  refresh.mockClear();
  root = await mkdtemp(join(tmpdir(), "collage-hosted-actions-"));
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

const settingsOf = (id: string): Settings => ({ name: id, width: 42, height: 29.7, unit: "cm", dpi: 300, layoutSystem: "pinwheel", order: "free" });

describe("project actions, hosted mode (M95)", () => {
  it("work on an alive session", async () => {
    const { storage, start, arrange, photos, settings } = await load("hosted_single_session");
    const id = await start(0);
    expect(await photos.addToCollage(id, ["IMG_1.jpg", "IMG_2.jpg", "IMG_3.jpg"])).toBe(true);
    expect(await arrange.rearrangeProject(id)).not.toBeNull();
    expect(await photos.swapPhotos(id, "IMG_1.jpg", "IMG_2.jpg")).toBe(true);
    expect(await photos.cropPhoto(id, "IMG_1.jpg", 0.2, 0.5)).toBe(true);
    expect(await photos.removeFromCollage(id, "IMG_3.jpg")).toBe(true);
    await photos.removePhoto(id, "IMG_3.jpg");
    expect((await settings.saveSettings(id, settingsOf(id))).status).toBe("saved");
    expect((await storage.readSettings(id)).order).toBe("free");
  });

  it("answer not found for an expired session, whose folder is still there, and change nothing", async () => {
    const { storage, start, arrange, photos, settings } = await load("hosted_single_session");
    const id = await start(5);
    const layout = { system: "slicing", frames: {}, data: null } as never;
    const calls: (() => Promise<unknown>)[] = [
      () => arrange.rearrangeProject(id),
      () => arrange.undoRearrangeProject(id, layout),
      () => photos.addToCollage(id, ["IMG_1.jpg"]),
      () => photos.removeFromCollage(id, "IMG_1.jpg"),
      () => photos.removePhoto(id, "IMG_1.jpg"),
      () => photos.swapPhotos(id, "IMG_1.jpg", "IMG_2.jpg"),
      () => photos.cropPhoto(id, "IMG_1.jpg", 0.2, 0.5),
      () => settings.saveSettings(id, settingsOf(id)),
    ];
    for (const call of calls) await expect(call()).rejects.toMatchObject({ kind: "not-found" });
    expect(await storage.readLayout(id)).toBeNull();
    expect((await storage.readPhotos(id)).map((p) => p.id)).toHaveLength(3);
    expect((await storage.readSettings(id)).order).toBe("filename");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("answer not found for an unknown or malformed session ID", async () => {
    const { photos } = await load("hosted_single_session");
    await expect(photos.addToCollage(crypto.randomUUID(), ["IMG_1.jpg"])).rejects.toMatchObject({ kind: "not-found" });
    await expect(photos.addToCollage("abc", ["IMG_1.jpg"])).rejects.toMatchObject({ kind: "not-found" });
  });

  it("refuse a new name for the session's project (M91, M93)", async () => {
    const { storage, start, settings } = await load("hosted_single_session");
    const id = await start(0);
    await expect(settings.saveSettings(id, { ...settingsOf(id), name: "Holiday" })).rejects.toThrow();
    expect(await storage.listProjects()).toEqual([id]);
  });
});

describe("switched-off actions (M91, M92)", () => {
  const preset = { name: "Square", width: 30, height: 30, unit: "cm" as const, dpi: 300 };

  it("project create, rename, delete and the preset actions are refused in the hosted mode", async () => {
    const { storage, start, projects, presets } = await load("hosted_single_session");
    const id = await start(0);
    await expect(projects.createProject({ ...settingsOf("Trip") })).rejects.toThrow();
    await expect(projects.renameProject(id, "Trip")).rejects.toThrow();
    await expect(projects.deleteProject(id)).rejects.toThrow();
    await expect(presets.savePreset(preset)).rejects.toThrow();
    await expect(presets.deletePreset("Puzzle landscape")).rejects.toThrow();
    await expect(presets.restoreDefaultPresets()).rejects.toThrow();
    expect(await storage.listProjects()).toEqual([id]);
    expect(await readdir(root)).toEqual([id]); // no presets.json either
    expect(refresh).not.toHaveBeenCalled();
  });

  it("still work in the local mode", async () => {
    const { storage, projects, presets } = await load("local");
    expect(await projects.createProject(settingsOf("Trip"))).toEqual({ ok: true, name: "Trip" });
    expect(await projects.renameProject("Trip", "Holiday")).toEqual({ ok: true, name: "Holiday" });
    expect((await presets.savePreset(preset)).ok).toBe(true);
    expect((await presets.deletePreset("Square")).map((p) => p.name)).not.toContain("Square");
    expect((await presets.restoreDefaultPresets()).length).toBeGreaterThan(0);
    await projects.deleteProject("Holiday");
    expect(await storage.listProjects()).toEqual([]);
  });
});
