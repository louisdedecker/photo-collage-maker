import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createStorage, type Settings, type Storage } from "@/lib/storage";
import { rearrange, restoreLayout } from ".";

let root: string;
let storage: Storage;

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

const bytes = new Uint8Array([1]);

async function project(photos: number, over: Partial<Settings> = {}) {
  await storage.createProject(settings(over));
  for (let i = 1; i <= photos; i++) {
    const portrait = i % 3 === 0;
    await storage.savePhoto("Trip", {
      name: `IMG_${i}.jpg`,
      source: bytes,
      thumbnail: bytes,
      width: portrait ? 3000 : 4000,
      height: portrait ? 4000 : 3000,
    });
  }
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "collage-arrange-"));
  storage = createStorage(root);
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("rearrange (M31, M55, M59)", () => {
  it("lays out every photo with the project's system and saves layout.json, photo list kept", async () => {
    await project(12);
    const layout = await rearrange(storage, "Trip", 1);
    expect(layout).not.toBeNull();
    expect(Object.keys(layout!.frames).sort()).toEqual((await storage.readPhotos("Trip")).map((p) => p.id).sort());
    expect(await storage.readLayout("Trip")).toEqual(layout);
    const file = JSON.parse(await readFile(join(root, "Trip", "layout.json"), "utf8"));
    expect(Object.keys(file.photos)).toHaveLength(12);
    expect(["pinwheel", "slicing"]).toContain(file.system);
  });

  it("the frames fill the canvas (M32)", async () => {
    await project(12);
    const layout = (await rearrange(storage, "Trip", 1))!;
    const area = Object.values(layout.frames).reduce((sum, f) => sum + f.w * f.h, 0);
    expect(area).toBeCloseTo(1, 6);
  });

  it("uses the system from settings.json: Slicing", async () => {
    await project(12, { layoutSystem: "slicing" });
    expect((await rearrange(storage, "Trip", 1))!.system).toBe("slicing");
  });

  it("another seed gives another layout, and replaces the saved one", async () => {
    await project(20);
    const first = (await rearrange(storage, "Trip", 1))!;
    const second = (await rearrange(storage, "Trip", 2))!;
    expect(second.frames).not.toEqual(first.frames);
    expect(await storage.readLayout("Trip")).toEqual(second);
  });

  it("the canvas ratio comes from the size: a portrait canvas gives other frames than a landscape one", async () => {
    await project(12, { width: 48, height: 64 });
    const portrait = (await rearrange(storage, "Trip", 1))!;
    await rm(join(root, "Trip"), { recursive: true });
    await project(12);
    const landscape = (await rearrange(storage, "Trip", 1))!;
    expect(portrait.frames).not.toEqual(landscape.frames);
  });

  it("a project without photos gets no layout", async () => {
    await project(0);
    expect(await rearrange(storage, "Trip", 1)).toBeNull();
    expect(await storage.readLayout("Trip")).toBeNull();
  });

  it("one photo fills the whole canvas", async () => {
    await project(1);
    const layout = (await rearrange(storage, "Trip", 1))!;
    expect(layout.frames["IMG_1.jpg"]).toMatchObject({ x: 0, y: 0, w: 1, h: 1 });
  });
});

describe("restoreLayout (M45)", () => {
  it("saves the given layout back, photo list kept", async () => {
    await project(12);
    const first = (await rearrange(storage, "Trip", 1))!;
    await rearrange(storage, "Trip", 2);
    expect(await restoreLayout(storage, "Trip", first)).toBe(true);
    expect(await storage.readLayout("Trip")).toEqual(first);
    expect(await storage.readPhotos("Trip")).toHaveLength(12);
  });

  it("refuses a layout that doesn't place exactly the project's photos: nothing saved", async () => {
    await project(12);
    const layout = (await rearrange(storage, "Trip", 1))!;
    const frames = Object.fromEntries(Object.entries(layout.frames).filter(([id]) => id !== "IMG_1.jpg"));
    expect(await restoreLayout(storage, "Trip", { ...layout, frames })).toBe(false);
    const extra = { ...layout.frames, "IMG_99.jpg": layout.frames["IMG_1.jpg"] };
    expect(await restoreLayout(storage, "Trip", { ...layout, frames: extra })).toBe(false);
    expect(await storage.readLayout("Trip")).toEqual(layout);
  });

  it("refuses a layout of the wrong shape", async () => {
    await project(2);
    await rearrange(storage, "Trip", 1);
    await expect(
      restoreLayout(storage, "Trip", { system: "nope", frames: { "IMG_1.jpg": {}, "IMG_2.jpg": {} } } as never),
    ).rejects.toMatchObject({ kind: "invalid" });
  });
});
