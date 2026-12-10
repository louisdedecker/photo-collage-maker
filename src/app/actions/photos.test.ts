import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/cache", () => ({ refresh }));

let root: string;
let actions: typeof import("./photos");
// Loaded after PROJECTS_DIR is set: `@/lib/storage` reads the config when it loads.
let createStorage: typeof import("@/lib/storage").createStorage;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "collage-photo-actions-"));
  vi.stubEnv("PROJECTS_DIR", root);
  actions = await import("./photos");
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
  for (let i = 1; i <= 6; i++) {
    await storage.savePhoto("Trip", { name: `IMG_${i}.jpg`, source: new Uint8Array([1]), thumbnail: new Uint8Array([1]), width: 4000, height: 3000 });
  }
});

const allPhotos = ["IMG_1.jpg", "IMG_2.jpg", "IMG_3.jpg", "IMG_4.jpg", "IMG_5.jpg", "IMG_6.jpg"];

describe("addToCollage (M38, M63, M64)", () => {
  it("adds the photos (a new layout for an empty collage, then a local rebuild) and refreshes the page", async () => {
    const storage = createStorage(root);
    expect(await actions.addToCollage("Trip", ["IMG_1.jpg", "IMG_2.jpg"])).toBe(true);
    expect(Object.keys((await storage.readLayout("Trip"))!.frames).sort()).toEqual(["IMG_1.jpg", "IMG_2.jpg"]);
    expect(await actions.addToCollage("Trip", ["IMG_5.jpg"])).toBe(true);
    expect(Object.keys((await storage.readLayout("Trip"))!.frames).sort()).toEqual(["IMG_1.jpg", "IMG_2.jpg", "IMG_5.jpg"]);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("nothing to add: false, no refresh", async () => {
    await actions.addToCollage("Trip", ["IMG_1.jpg"]);
    refresh.mockClear();
    expect(await actions.addToCollage("Trip", ["IMG_1.jpg", "nope.jpg"])).toBe(false);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("rejects input of the wrong type", async () => {
    await expect(actions.addToCollage("Trip", "IMG_1.jpg" as unknown as string[])).rejects.toThrow();
    await expect(actions.addToCollage("Trip", [1] as unknown as string[])).rejects.toThrow();
  });
});

describe("removeFromCollage (M62)", () => {
  it("takes the photo out of the collage, keeps its files, refreshes the page", async () => {
    const storage = createStorage(root);
    await actions.addToCollage("Trip", allPhotos);
    refresh.mockClear();
    expect(await actions.removeFromCollage("Trip", "IMG_3.jpg")).toBe(true);
    expect(Object.keys((await storage.readLayout("Trip"))!.frames)).not.toContain("IMG_3.jpg");
    expect(await readdir(join(root, "Trip", "sources"))).toContain("IMG_3.jpg");
    expect(refresh).toHaveBeenCalled();
  });

  it("a photo not in the collage: false, no refresh", async () => {
    expect(await actions.removeFromCollage("Trip", "IMG_3.jpg")).toBe(false);
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("removePhoto (M28)", () => {
  it("deletes the photo, takes it out of the layout and refreshes the page", async () => {
    const storage = createStorage(root);
    const { addToCollage } = await import("@/lib/arrange");
    await addToCollage(storage, "Trip", allPhotos, 1);
    await actions.removePhoto("Trip", "IMG_3.jpg");
    expect(Object.keys((await storage.readLayout("Trip"))!.frames).sort()).toEqual(
      ["IMG_1.jpg", "IMG_2.jpg", "IMG_4.jpg", "IMG_5.jpg", "IMG_6.jpg"],
    );
    expect(await readdir(join(root, "Trip", "sources"))).not.toContain("IMG_3.jpg");
    expect(refresh).toHaveBeenCalled();
  });

  it("an unknown photo throws: no refresh", async () => {
    await expect(actions.removePhoto("Trip", "IMG_9.jpg")).rejects.toThrow();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("rejects input that isn't a string", async () => {
    await expect(actions.removePhoto(42 as unknown as string, "IMG_1.jpg")).rejects.toThrow();
    await expect(actions.removePhoto("Trip", null as unknown as string)).rejects.toThrow();
  });
});

describe("swapPhotos (M36)", () => {
  it("swaps the two photos with a local rebuild, saves and refreshes the page", async () => {
    const storage = createStorage(root);
    const { addToCollage } = await import("@/lib/arrange");
    const before = (await addToCollage(storage, "Trip", allPhotos, 1))!;
    expect(await actions.swapPhotos("Trip", "IMG_1.jpg", "IMG_6.jpg")).toBe(true);
    const after = (await storage.readLayout("Trip"))!;
    expect(after).not.toEqual(before);
    expect(Object.keys(after.frames).sort()).toEqual(Object.keys(before.frames).sort());
    expect(refresh).toHaveBeenCalled();
  });

  it("nothing to swap (no layout, same photo): false, no refresh", async () => {
    expect(await actions.swapPhotos("Trip", "IMG_1.jpg", "IMG_2.jpg")).toBe(false);
    const { rearrange } = await import("@/lib/arrange");
    await rearrange(createStorage(root), "Trip", 1);
    expect(await actions.swapPhotos("Trip", "IMG_1.jpg", "IMG_1.jpg")).toBe(false);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("rejects input that isn't a string", async () => {
    await expect(actions.swapPhotos(42 as unknown as string, "IMG_1.jpg", "IMG_2.jpg")).rejects.toThrow();
    await expect(actions.swapPhotos("Trip", null as unknown as string, "IMG_2.jpg")).rejects.toThrow();
    await expect(actions.swapPhotos("Trip", "IMG_1.jpg", {} as unknown as string)).rejects.toThrow();
  });
});

describe("cropPhoto (M40, M41)", () => {
  it("saves the crop position and refreshes the page", async () => {
    const storage = createStorage(root);
    const { addToCollage } = await import("@/lib/arrange");
    await addToCollage(storage, "Trip", allPhotos, 1);
    expect(await actions.cropPhoto("Trip", "IMG_2.jpg", 0.1, 0.8)).toBe(true);
    expect((await storage.readLayout("Trip"))!.frames["IMG_2.jpg"]).toMatchObject({ cropX: 0.1, cropY: 0.8 });
    expect(refresh).toHaveBeenCalled();
  });

  it("nothing to crop (no layout, unknown photo): false, no refresh", async () => {
    expect(await actions.cropPhoto("Trip", "IMG_1.jpg", 0.5, 0.5)).toBe(false);
    const { rearrange } = await import("@/lib/arrange");
    await rearrange(createStorage(root), "Trip", 1);
    expect(await actions.cropPhoto("Trip", "IMG_9.jpg", 0.5, 0.5)).toBe(false);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("rejects input that isn't a string or a finite number", async () => {
    await expect(actions.cropPhoto(42 as unknown as string, "IMG_1.jpg", 0, 0)).rejects.toThrow();
    await expect(actions.cropPhoto("Trip", null as unknown as string, 0, 0)).rejects.toThrow();
    await expect(actions.cropPhoto("Trip", "IMG_1.jpg", "0" as unknown as number, 0)).rejects.toThrow();
    await expect(actions.cropPhoto("Trip", "IMG_1.jpg", 0, Number.NaN)).rejects.toThrow();
  });
});
