import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/cache", () => ({ refresh }));

let root: string;
let actions: typeof import("./arrange");
// Loaded after PROJECTS_DIR is set: `@/lib/storage` reads the config when it loads.
let createStorage: typeof import("@/lib/storage").createStorage;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "collage-arrange-actions-"));
  vi.stubEnv("PROJECTS_DIR", root);
  actions = await import("./arrange");
  ({ createStorage } = await import("@/lib/storage"));
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

beforeEach(async () => {
  refresh.mockClear();
  await rm(join(root, "Trip"), { recursive: true, force: true });
  const storage = createStorage(root);
  await storage.createProject({ name: "Trip", width: 64, height: 48, unit: "cm", dpi: 300, layoutSystem: "pinwheel", order: "filename" });
});

const layoutFile = async () => JSON.parse(await readFile(join(root, "Trip", "layout.json"), "utf8"));

async function addPhotos(count: number) {
  const storage = createStorage(root);
  for (let i = 1; i <= count; i++) {
    await storage.savePhoto("Trip", { name: `IMG_${i}.jpg`, source: new Uint8Array([1]), thumbnail: new Uint8Array([1]), width: 4000, height: 3000 });
  }
}

/** Puts the first `count` photos in the collage. */
async function place(count: number) {
  const { addToCollage } = await import("@/lib/arrange");
  const ids = Array.from({ length: count }, (_, i) => `IMG_${i + 1}.jpg`);
  await addToCollage(createStorage(root), "Trip", ids, 1);
}

describe("rearrangeProject (M31)", () => {
  it("rebuilds the layout of the photos in the collage only, and refreshes the page", async () => {
    await addPhotos(8);
    await place(6);
    const before = await layoutFile();
    expect(await actions.rearrangeProject("Trip")).toEqual({ previous: { system: before.system, frames: before.frames, data: before.data } });
    expect(Object.keys((await layoutFile()).frames).sort()).toEqual(Object.keys(before.frames).sort());
    expect(refresh).toHaveBeenCalled();
  });

  it("each call uses a new seed: the layouts differ", async () => {
    await addPhotos(20);
    await place(20);
    const seen = new Set<string>();
    for (let i = 0; i < 3; i++) {
      await actions.rearrangeProject("Trip");
      seen.add(JSON.stringify((await layoutFile()).frames));
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it("an empty collage: nothing saved, no refresh", async () => {
    await addPhotos(3);
    expect(await actions.rearrangeProject("Trip")).toBeNull();
    expect((await layoutFile()).frames).toBeUndefined();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("returns the layout it replaced, for undo (M45)", async () => {
    await addPhotos(6);
    await place(6);
    const first = await layoutFile();
    const result = await actions.rearrangeProject("Trip");
    expect(result?.previous).toEqual({ system: first.system, frames: first.frames, data: first.data });
  });

  it("rejects a name that isn't a string", async () => {
    await expect(actions.rearrangeProject(42 as unknown as string)).rejects.toThrow();
  });
});

describe("undoRearrangeProject (M45)", () => {
  it("saves the previous layout back and refreshes the page", async () => {
    await addPhotos(6);
    await place(6);
    const first = await layoutFile();
    const { previous } = (await actions.rearrangeProject("Trip"))!;
    refresh.mockClear();
    expect(await actions.undoRearrangeProject("Trip", previous!)).toBe(true);
    expect((await layoutFile()).frames).toEqual(first.frames);
    expect(Object.keys((await layoutFile()).photos)).toHaveLength(6);
    expect(refresh).toHaveBeenCalled();
  });

  it("with a layout system: the Layout setting goes back too (M58)", async () => {
    await addPhotos(6);
    await place(6);
    const first = await layoutFile();
    const settings = await createStorage(root).readSettings("Trip");
    await createStorage(root).writeSettings("Trip", { ...settings, layoutSystem: "slicing" });
    await actions.rearrangeProject("Trip");
    expect(await actions.undoRearrangeProject("Trip", { system: first.system, frames: first.frames, data: first.data }, "pinwheel")).toBe(true);
    expect((await createStorage(root).readSettings("Trip")).layoutSystem).toBe("pinwheel");
    await expect(actions.undoRearrangeProject("Trip", first, "grid" as never)).rejects.toThrow();
  });

  it("a layout for other photos is refused: nothing saved, no refresh", async () => {
    await addPhotos(7);
    await place(6);
    const { previous: layout } = (await actions.rearrangeProject("Trip"))!;
    const { addToCollage } = await import("@/lib/arrange");
    await addToCollage(createStorage(root), "Trip", ["IMG_7.jpg"], 1);
    refresh.mockClear();
    expect(await actions.undoRearrangeProject("Trip", layout!)).toBe(false);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("rejects input that isn't a layout", async () => {
    await expect(actions.undoRearrangeProject("Trip", null as never)).rejects.toThrow();
    await expect(actions.undoRearrangeProject(42 as unknown as string, { system: "pinwheel", frames: {}, data: null })).rejects.toThrow();
  });
});
