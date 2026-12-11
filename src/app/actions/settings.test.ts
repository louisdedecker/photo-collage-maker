import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Settings } from "@/lib/storage";

const refresh = vi.fn();
vi.mock("next/cache", () => ({ refresh }));

let root: string;
let actions: typeof import("./settings");
// Loaded after PROJECTS_DIR is set: `@/lib/storage` reads the config when it loads.
let createStorage: typeof import("@/lib/storage").createStorage;

const settings = (over: Partial<Settings> = {}): Settings => ({
  name: "Trip",
  width: 64,
  height: 48,
  unit: "cm",
  dpi: 300,
  layoutSystem: "pinwheel",
  order: "filename",
  ...over,
});

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "collage-settings-actions-"));
  vi.stubEnv("PROJECTS_DIR", root);
  actions = await import("./settings");
  ({ createStorage } = await import("@/lib/storage"));
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

beforeEach(async () => {
  refresh.mockClear();
  for (const name of ["Trip", "Summer"]) await rm(join(root, name), { recursive: true, force: true });
  const storage = createStorage(root);
  await storage.createProject(settings());
  for (let i = 1; i <= 4; i++) {
    await storage.savePhoto("Trip", { name: `IMG_${i}.jpg`, source: new Uint8Array([1]), thumbnail: new Uint8Array([1]), width: 4000, height: 3000 });
  }
  const { addToCollage } = await import("@/lib/arrange");
  await addToCollage(storage, "Trip", ["IMG_1.jpg", "IMG_2.jpg", "IMG_3.jpg", "IMG_4.jpg"], 1);
});

const settingsFile = async (name = "Trip") => JSON.parse(await readFile(join(root, name, "settings.json"), "utf8"));

describe("saveSettings (M13, M14, M14b, M58)", () => {
  it("saves and refreshes the page", async () => {
    expect(await actions.saveSettings("Trip", settings({ dpi: 150 }))).toEqual({ status: "saved", name: "Trip", rearranged: false });
    expect((await settingsFile()).dpi).toBe(150);
    expect(refresh).toHaveBeenCalled();
  });

  it("a ratio change asks first: nothing saved, no refresh; with rearrange: saved and rebuilt", async () => {
    expect(await actions.saveSettings("Trip", settings({ width: 50, height: 50 }))).toEqual({ status: "ratio" });
    expect(refresh).not.toHaveBeenCalled();
    expect(await actions.saveSettings("Trip", settings({ width: 50, height: 50 }), { rearrange: true })).toEqual({
      status: "saved",
      name: "Trip",
      rearranged: true,
    });
    expect((await settingsFile()).width).toBe(50);
    expect(refresh).toHaveBeenCalled();
  });

  it("a layout system change asks first; with rearrange: saved, rebuilt, the old layout and system returned for undo", async () => {
    expect(await actions.saveSettings("Trip", settings({ layoutSystem: "slicing" }))).toEqual({ status: "system" });
    expect(refresh).not.toHaveBeenCalled();
    const result = await actions.saveSettings("Trip", settings({ layoutSystem: "slicing" }), { rearrange: true });
    expect(result).toMatchObject({ status: "saved", rearranged: true, previous: { layoutSystem: "pinwheel" } });
    expect((await settingsFile()).layoutSystem).toBe("slicing");
    expect(refresh).toHaveBeenCalled();
  });

  it("a rename: saved under the new name, no refresh (the old address is gone; the page moves)", async () => {
    expect(await actions.saveSettings("Trip", settings({ name: "Summer" }))).toEqual({ status: "saved", name: "Summer", rearranged: false });
    expect((await settingsFile("Summer")).name).toBe("Summer");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("a broken name rule: the rule, no refresh", async () => {
    expect(await actions.saveSettings("Trip", settings({ name: "" }))).toEqual({ status: "bad-name", rule: "required" });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("refuses a size or DPI over the limits, saves nothing (M68, M69)", async () => {
    await expect(actions.saveSettings("Trip", settings({ dpi: 400 }))).rejects.toThrow(RangeError);
    await expect(actions.saveSettings("Trip", settings({ width: 100, height: 75 }), { rearrange: true })).rejects.toThrow(RangeError);
    expect(await settingsFile()).toMatchObject({ width: 64, height: 48, dpi: 300 });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("a project saved over the limits can still change its name, layout or order, not keep a too-big size change", async () => {
    await writeFile(join(root, "Trip", "settings.json"), JSON.stringify({ ...(await settingsFile()), dpi: 600 }));
    expect(await actions.saveSettings("Trip", settings({ dpi: 600, order: "free" }))).toMatchObject({ status: "saved" });
    expect(await actions.saveSettings("Trip", settings({ dpi: 600, name: "Summer" }))).toMatchObject({ status: "saved", name: "Summer" });
    await expect(actions.saveSettings("Summer", settings({ name: "Summer", dpi: 500 }))).rejects.toThrow(RangeError);
    expect(await actions.saveSettings("Summer", settings({ name: "Summer", dpi: 300 }))).toMatchObject({ status: "saved" });
  });

  it("rejects input of the wrong type", async () => {
    await expect(actions.saveSettings(42 as unknown as string, settings())).rejects.toThrow();
    await expect(actions.saveSettings("Trip", null as never)).rejects.toThrow();
    await expect(actions.saveSettings("Trip", settings({ name: 1 as never }))).rejects.toThrow();
  });
});
