import { mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { swapPhotos, type Frame, type Layout } from "@/lib/layout";
import { createStorage, type Settings, type Storage } from "@/lib/storage";
import {
  addToCollage,
  changeSettings,
  cropProjectPhoto,
  placeImported,
  rearrange,
  removeFromCollage,
  removeProjectPhoto,
  restoreLayout,
  swapProjectPhotos,
} from ".";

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

/** [Add all photos] (M63): a new layout with every photo of the library. */
async function arrangeAll(seed: number) {
  const ids = (await storage.readPhotos("Trip")).map((p) => p.id);
  return addToCollage(storage, "Trip", ids, seed);
}

const filledArea = (layout: Layout) => Object.values(layout.frames).reduce((sum, f) => sum + f.w * f.h, 0);

/** Share of the frames of `before` still exactly where they were in `after`. */
const unmovedShare = (before: Layout, after: Layout) => {
  const ids = Object.keys(before.frames).filter((id) => after.frames[id]);
  const same = (a: Frame, b: Frame) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
  return ids.filter((id) => same(before.frames[id], after.frames[id])).length / ids.length;
};

describe("a new layout: addToCollage with an empty collage (M29, M63, M55, M59)", () => {
  it("lays out every given photo with the project's system and saves layout.json, photo list kept", async () => {
    await project(12);
    const layout = await arrangeAll(1);
    expect(layout).not.toBeNull();
    expect(Object.keys(layout!.frames).sort()).toEqual((await storage.readPhotos("Trip")).map((p) => p.id).sort());
    expect(await storage.readLayout("Trip")).toEqual(layout);
    const file = JSON.parse(await readFile(join(root, "Trip", "layout.json"), "utf8"));
    expect(Object.keys(file.photos)).toHaveLength(12);
    expect(["pinwheel", "slicing"]).toContain(file.system);
  });

  it("the frames fill the canvas (M32)", async () => {
    await project(12);
    const layout = (await arrangeAll(1))!;
    const area = Object.values(layout.frames).reduce((sum, f) => sum + f.w * f.h, 0);
    expect(area).toBeCloseTo(1, 6);
  });

  it("uses the system from settings.json: Slicing", async () => {
    await project(12, { layoutSystem: "slicing" });
    expect((await arrangeAll(1))!.system).toBe("slicing");
  });

  it("another seed gives another layout", async () => {
    await project(20);
    const first = (await arrangeAll(1))!;
    await storage.writeLayout("Trip", null);
    const second = (await arrangeAll(2))!;
    expect(second.frames).not.toEqual(first.frames);
    expect(await storage.readLayout("Trip")).toEqual(second);
  });

  it("the canvas ratio comes from the size: a portrait canvas gives other frames than a landscape one", async () => {
    await project(12, { width: 48, height: 64 });
    const portrait = (await arrangeAll(1))!;
    await rm(join(root, "Trip"), { recursive: true });
    await project(12);
    const landscape = (await arrangeAll(1))!;
    expect(portrait.frames).not.toEqual(landscape.frames);
  });

  it("a project without photos gets no layout", async () => {
    await project(0);
    expect(await arrangeAll(1)).toBeNull();
    expect(await storage.readLayout("Trip")).toBeNull();
  });

  it("only the photos given: the photos of an import ([Arrange], M29) or one photo (M64)", async () => {
    await project(8);
    const layout = (await addToCollage(storage, "Trip", ["IMG_6.jpg", "IMG_7.jpg", "IMG_8.jpg", "nope.jpg"], 1))!;
    expect(Object.keys(layout.frames).sort()).toEqual(["IMG_6.jpg", "IMG_7.jpg", "IMG_8.jpg"]);
    expect(filledArea(layout)).toBeCloseTo(1, 6);
    await storage.writeLayout("Trip", null);
    const one = (await addToCollage(storage, "Trip", ["IMG_2.jpg"], 1))!;
    expect(one.frames).toEqual({ "IMG_2.jpg": { x: 0, y: 0, w: 1, h: 1, cropX: 0.5, cropY: 0.5 } });
    expect(await storage.readPhotos("Trip")).toHaveLength(8);
  });

  it("one photo fills the whole canvas", async () => {
    await project(1);
    const layout = (await arrangeAll(1))!;
    expect(layout.frames["IMG_1.jpg"]).toMatchObject({ x: 0, y: 0, w: 1, h: 1 });
  });
});

describe("rearrange (M31)", () => {
  it("rebuilds the layout for the photos in the collage only, not the whole library", async () => {
    await project(12);
    const first = (await addToCollage(storage, "Trip", ["IMG_1.jpg", "IMG_2.jpg", "IMG_3.jpg", "IMG_4.jpg", "IMG_5.jpg", "IMG_6.jpg"], 1))!;
    const second = (await rearrange(storage, "Trip", 2))!;
    expect(Object.keys(second.frames).sort()).toEqual(Object.keys(first.frames).sort());
    expect(second.frames).not.toEqual(first.frames);
    expect(filledArea(second)).toBeCloseTo(1, 6);
    expect(await storage.readLayout("Trip")).toEqual(second);
  });

  it("uses the project's current system", async () => {
    await project(12);
    await arrangeAll(1);
    const current = await storage.readSettings("Trip");
    await storage.writeSettings("Trip", { ...current, layoutSystem: "slicing" });
    expect((await rearrange(storage, "Trip", 2))!.system).toBe("slicing");
  });

  it("an empty collage: null, nothing saved, even with photos in the library", async () => {
    await project(5);
    expect(await rearrange(storage, "Trip", 1)).toBeNull();
    expect(await storage.readLayout("Trip")).toBeNull();
  });
});

describe("addToCollage with photos in the collage (M38, M64, M65)", () => {
  it("places the new photos with a local rebuild: the others stay in the collage, most frames don't move", async () => {
    await project(43);
    const ids = (await storage.readPhotos("Trip")).map((p) => p.id);
    const before = (await addToCollage(storage, "Trip", ids.slice(0, 40), 1))!;
    const after = (await addToCollage(storage, "Trip", ids.slice(40), 5))!;
    expect(Object.keys(after.frames).sort()).toEqual([...ids].sort());
    expect(filledArea(after)).toBeCloseTo(1, 6);
    expect(unmovedShare(before, after)).toBeGreaterThan(0.3);
    expect(after.system).toBe(before.system);
    expect(await storage.readLayout("Trip")).toEqual(after);
  });

  it("photos already in the collage or unknown are left out; nothing to add: null, nothing saved", async () => {
    await project(6);
    const layout = (await addToCollage(storage, "Trip", ["IMG_1.jpg", "IMG_2.jpg", "IMG_3.jpg"], 1))!;
    expect(await addToCollage(storage, "Trip", ["IMG_1.jpg", "nope.jpg"], 2)).toBeNull();
    expect(await addToCollage(storage, "Trip", [], 2)).toBeNull();
    expect(await storage.readLayout("Trip")).toEqual(layout);
    const added = (await addToCollage(storage, "Trip", ["IMG_1.jpg", "IMG_4.jpg"], 2))!;
    expect(Object.keys(added.frames).sort()).toEqual(["IMG_1.jpg", "IMG_2.jpg", "IMG_3.jpg", "IMG_4.jpg"]);
  });
});

describe("removeFromCollage (M62, M37)", () => {
  it("takes the photo out with a local rebuild; its files and library entry stay", async () => {
    await project(40);
    const before = (await arrangeAll(1))!;
    expect(await removeFromCollage(storage, "Trip", "IMG_7.jpg", 3)).toBe(true);
    const after = (await storage.readLayout("Trip"))!;
    expect(Object.keys(after.frames).sort()).toEqual(Object.keys(before.frames).filter((id) => id !== "IMG_7.jpg").sort());
    expect(filledArea(after)).toBeCloseTo(1, 6);
    expect(unmovedShare(before, after)).toBeGreaterThan(0.5);
    expect((await storage.readPhotos("Trip")).map((p) => p.id)).toContain("IMG_7.jpg");
    expect(await readdir(join(root, "Trip", "sources"))).toContain("IMG_7.jpg");
    expect(await readdir(join(root, "Trip", "thumbnails"))).toContain("IMG_7.jpg");
  });

  it("the last photo leaves an empty collage (M63); the photo stays in the library", async () => {
    await project(2);
    await addToCollage(storage, "Trip", ["IMG_1.jpg"], 1);
    expect(await removeFromCollage(storage, "Trip", "IMG_1.jpg", 1)).toBe(true);
    expect(await storage.readLayout("Trip")).toBeNull();
    expect(await storage.readPhotos("Trip")).toHaveLength(2);
  });

  it("a photo not in the collage, or no layout: false, nothing saved", async () => {
    await project(4);
    expect(await removeFromCollage(storage, "Trip", "IMG_1.jpg", 1)).toBe(false);
    const layout = await addToCollage(storage, "Trip", ["IMG_1.jpg", "IMG_2.jpg"], 1);
    expect(await removeFromCollage(storage, "Trip", "IMG_3.jpg", 1)).toBe(false);
    expect(await storage.readLayout("Trip")).toEqual(layout);
  });
});

describe("removeProjectPhoto (M28, M37)", () => {
  it("deletes the photo and closes its gap with a local rebuild: most frames don't move", async () => {
    await project(40);
    const before = (await arrangeAll(1))!;
    await removeProjectPhoto(storage, "Trip", "IMG_7.jpg", 3);
    const after = (await storage.readLayout("Trip"))!;
    expect(Object.keys(after.frames).sort()).toEqual(Object.keys(before.frames).filter((id) => id !== "IMG_7.jpg").sort());
    const area = Object.values(after.frames).reduce((sum, f) => sum + f.w * f.h, 0);
    expect(area).toBeCloseTo(1, 6);
    const unmoved = Object.keys(after.frames).filter((id) => isDeepStrictEqual(after.frames[id], before.frames[id]));
    expect(unmoved.length).toBeGreaterThan(Object.keys(after.frames).length / 2);
    expect((await storage.readPhotos("Trip")).map((p) => p.id)).not.toContain("IMG_7.jpg");
    expect(await readdir(join(root, "Trip", "sources"))).not.toContain("IMG_7.jpg");
    expect(await readdir(join(root, "Trip", "thumbnails"))).not.toContain("IMG_7.jpg");
  });

  it("the layout's last photo: the project is left without a layout", async () => {
    await project(1);
    await arrangeAll(1);
    await removeProjectPhoto(storage, "Trip", "IMG_1.jpg", 1);
    expect(await storage.readLayout("Trip")).toBeNull();
    expect(await storage.readPhotos("Trip")).toEqual([]);
  });

  it("a photo not in the layout: the layout stays as it is", async () => {
    await project(5);
    const layout = (await arrangeAll(1))!;
    await storage.savePhoto("Trip", { name: "IMG_9.jpg", source: bytes, thumbnail: bytes, width: 4000, height: 3000 });
    await removeProjectPhoto(storage, "Trip", "IMG_9.jpg", 1);
    expect(await storage.readLayout("Trip")).toEqual(layout);
    expect(await storage.readPhotos("Trip")).toHaveLength(5);
  });

  it("without a layout: only the photo goes", async () => {
    await project(3);
    await removeProjectPhoto(storage, "Trip", "IMG_2.jpg", 1);
    expect(await storage.readLayout("Trip")).toBeNull();
    expect((await storage.readPhotos("Trip")).map((p) => p.id)).toEqual(["IMG_1.jpg", "IMG_3.jpg"]);
  });

  it("an unknown photo is not-found: nothing changes", async () => {
    await project(3);
    const layout = await arrangeAll(1);
    await expect(removeProjectPhoto(storage, "Trip", "IMG_9.jpg", 1)).rejects.toMatchObject({ kind: "not-found" });
    expect(await storage.readLayout("Trip")).toEqual(layout);
  });
});

describe("swapProjectPhotos (M36, M37)", () => {
  it("swaps with the layout's own local rebuild (pinned photos) and saves it: most frames don't move", async () => {
    await project(40);
    const before = (await arrangeAll(1))!;
    const photos = await storage.readPhotos("Trip");
    // IMG_3 is a portrait, IMG_20 a landscape.
    const after = (await swapProjectPhotos(storage, "Trip", "IMG_3.jpg", "IMG_20.jpg", 2))!;
    expect(after).toEqual(
      swapPhotos(before, "IMG_3.jpg", "IMG_20.jpg", { photos, canvasRatio: 64 / 48, seed: 2 }).layout,
    );
    expect(await storage.readLayout("Trip")).toEqual(after);
    expect(after.frames["IMG_3.jpg"]).not.toEqual(before.frames["IMG_3.jpg"]);
    expect(Object.keys(after.frames).sort()).toEqual(Object.keys(before.frames).sort());
    const area = Object.values(after.frames).reduce((sum, f) => sum + f.w * f.h, 0);
    expect(area).toBeCloseTo(1, 6);
    const unmoved = Object.keys(after.frames).filter((id) => isDeepStrictEqual(after.frames[id], before.frames[id]));
    expect(unmoved.length).toBeGreaterThan(Object.keys(after.frames).length / 2);
  });

  it("a photo onto itself, or a photo not in the layout: nothing saved, null", async () => {
    await project(5);
    const layout = (await arrangeAll(1))!;
    await storage.savePhoto("Trip", { name: "IMG_9.jpg", source: bytes, thumbnail: bytes, width: 4000, height: 3000 });
    expect(await swapProjectPhotos(storage, "Trip", "IMG_1.jpg", "IMG_1.jpg", 1)).toBeNull();
    expect(await swapProjectPhotos(storage, "Trip", "IMG_1.jpg", "IMG_9.jpg", 1)).toBeNull();
    expect(await swapProjectPhotos(storage, "Trip", "IMG_1.jpg", "nope.jpg", 1)).toBeNull();
    expect(await storage.readLayout("Trip")).toEqual(layout);
  });

  it("without a layout: null, nothing saved", async () => {
    await project(3);
    expect(await swapProjectPhotos(storage, "Trip", "IMG_1.jpg", "IMG_2.jpg", 1)).toBeNull();
    expect(await storage.readLayout("Trip")).toBeNull();
  });
});

describe("cropProjectPhoto (M40, M41)", () => {
  it("saves the photo's crop position, nothing else changes", async () => {
    await project(6);
    const before = (await arrangeAll(1))!;
    const after = (await cropProjectPhoto(storage, "Trip", "IMG_3.jpg", 0.2, 0.9))!;
    expect(after.frames["IMG_3.jpg"]).toEqual({ ...before.frames["IMG_3.jpg"], cropX: 0.2, cropY: 0.9 });
    expect(after).toEqual({ ...before, frames: { ...before.frames, "IMG_3.jpg": after.frames["IMG_3.jpg"] } });
    expect(await storage.readLayout("Trip")).toEqual(after);
  });

  it("keeps the crop between 0 and 1, so the frame stays covered", async () => {
    await project(3);
    await arrangeAll(1);
    const after = (await cropProjectPhoto(storage, "Trip", "IMG_1.jpg", -0.3, 1.7))!;
    expect(after.frames["IMG_1.jpg"]).toMatchObject({ cropX: 0, cropY: 1 });
  });

  it("no layout, or a photo not in it: null, nothing saved", async () => {
    await project(3);
    expect(await cropProjectPhoto(storage, "Trip", "IMG_1.jpg", 0, 0)).toBeNull();
    expect(await storage.readLayout("Trip")).toBeNull();
    const layout = await arrangeAll(1);
    expect(await cropProjectPhoto(storage, "Trip", "IMG_9.jpg", 0, 0)).toBeNull();
    expect(await storage.readLayout("Trip")).toEqual(layout);
  });
});

describe("placeImported (M23c, M38)", () => {
  const save = (name: string, width: number, height: number) =>
    storage.savePhoto("Trip", { name, source: bytes, thumbnail: bytes, width, height });

  it("new photos are not placed: they stay in the library until the user adds them (M38, M30)", async () => {
    await project(12);
    const before = (await arrangeAll(1))!;
    const photos = await storage.readPhotos("Trip");
    await save("NEW_1.jpg", 4000, 3000);
    expect(await placeImported(storage, "Trip", photos, ["NEW_1.jpg"], 5)).toEqual(before);
    expect(await storage.readLayout("Trip")).toEqual(before);
  });

  it("an overwritten photo that isn't in the collage stays out of it", async () => {
    await project(6);
    const layout = (await addToCollage(storage, "Trip", ["IMG_1.jpg", "IMG_2.jpg", "IMG_3.jpg"], 1))!;
    const photos = await storage.readPhotos("Trip");
    await save("IMG_5.jpg", 3000, 4000);
    expect(await placeImported(storage, "Trip", photos, ["IMG_5.jpg"], 5)).toEqual(layout);
  });

  it("an overwritten photo with new proportions keeps its place, gets a frame of its new shape and a centred crop", async () => {
    await project(40);
    const arranged = (await arrangeAll(1))!;
    // IMG_1 is landscape; its crop was moved by hand.
    const moved = { ...arranged, frames: { ...arranged.frames, "IMG_1.jpg": { ...arranged.frames["IMG_1.jpg"], cropX: 0.2 } } };
    await storage.writeLayout("Trip", moved);
    const photos = await storage.readPhotos("Trip");
    await save("IMG_1.jpg", 3000, 4000);
    const placed = (await placeImported(storage, "Trip", photos, ["IMG_1.jpg"], 5))!;
    const f = placed.frames["IMG_1.jpg"];
    const old = arranged.frames["IMG_1.jpg"];
    expect(Math.min(f.x + f.w, old.x + old.w) - Math.max(f.x, old.x)).toBeGreaterThan(0);
    expect(Math.min(f.y + f.h, old.y + old.h) - Math.max(f.y, old.y)).toBeGreaterThan(0);
    expect((f.w * (64 / 48)) / f.h).toBeLessThan(1);
    expect(f).toMatchObject({ cropX: 0.5, cropY: 0.5 });
    expect(filledArea(placed)).toBeCloseTo(1, 6);
    expect(unmovedShare(arranged, placed)).toBeGreaterThan(0.5);
    expect(await storage.readLayout("Trip")).toEqual(placed);
  });

  it("an overwritten photo with the same proportions keeps its frame; only its crop goes back to centred", async () => {
    await project(12);
    const arranged = (await arrangeAll(1))!;
    const moved = { ...arranged, frames: { ...arranged.frames, "IMG_1.jpg": { ...arranged.frames["IMG_1.jpg"], cropY: 0.9 } } };
    await storage.writeLayout("Trip", moved);
    const photos = await storage.readPhotos("Trip");
    await save("IMG_1.jpg", 8000, 6000);
    const placed = (await placeImported(storage, "Trip", photos, ["IMG_1.jpg"], 5))!;
    expect(placed).toEqual(arranged);
    expect(await storage.readLayout("Trip")).toEqual(arranged);
  });

  it("without a layout: nothing is placed or saved (the offer to arrange asks, M29)", async () => {
    await project(3);
    const photos = await storage.readPhotos("Trip");
    await save("NEW_1.jpg", 4000, 3000);
    expect(await placeImported(storage, "Trip", photos, ["NEW_1.jpg"], 1)).toBeNull();
    expect(await storage.readLayout("Trip")).toBeNull();
  });

  it("nothing imported: the layout stays as it is", async () => {
    await project(5);
    const layout = (await arrangeAll(1))!;
    expect(await placeImported(storage, "Trip", await storage.readPhotos("Trip"), [], 1)).toEqual(layout);
    expect(await storage.readLayout("Trip")).toEqual(layout);
  });
});

describe("restoreLayout (M45)", () => {
  it("saves the given layout back, photo list kept", async () => {
    await project(12);
    const first = (await arrangeAll(1))!;
    await rearrange(storage, "Trip", 2);
    expect(await restoreLayout(storage, "Trip", first)).toBe(true);
    expect(await storage.readLayout("Trip")).toEqual(first);
    expect(await storage.readPhotos("Trip")).toHaveLength(12);
  });

  it("with a layout system: puts the Layout setting back too (M58)", async () => {
    await project(12);
    const first = (await arrangeAll(1))!;
    await changeSettings(storage, "Trip", settings({ layoutSystem: "slicing" }), { seed: 2, rearrange: true });
    expect(await restoreLayout(storage, "Trip", first, "pinwheel")).toBe(true);
    expect(await storage.readLayout("Trip")).toEqual(first);
    expect(await storage.readSettings("Trip")).toEqual(settings());
  });

  it("a layout of a collage with photos left out of it: restored", async () => {
    await project(12);
    const first = (await addToCollage(storage, "Trip", ["IMG_1.jpg", "IMG_2.jpg", "IMG_3.jpg", "IMG_4.jpg"], 1))!;
    await rearrange(storage, "Trip", 2);
    expect(await restoreLayout(storage, "Trip", first)).toBe(true);
    expect(await storage.readLayout("Trip")).toEqual(first);
  });

  it("refuses a layout that doesn't place exactly the photos in the collage, or an empty collage: nothing saved", async () => {
    await project(12);
    const layout = (await arrangeAll(1))!;
    const frames = Object.fromEntries(Object.entries(layout.frames).filter(([id]) => id !== "IMG_1.jpg"));
    expect(await restoreLayout(storage, "Trip", { ...layout, frames })).toBe(false);
    const extra = { ...layout.frames, "IMG_99.jpg": layout.frames["IMG_1.jpg"] };
    expect(await restoreLayout(storage, "Trip", { ...layout, frames: extra })).toBe(false);
    expect(await storage.readLayout("Trip")).toEqual(layout);
    await storage.writeLayout("Trip", null);
    expect(await restoreLayout(storage, "Trip", layout, "slicing")).toBe(false);
    expect(await storage.readLayout("Trip")).toBeNull();
    expect(await storage.readSettings("Trip")).toEqual(settings());
  });

  it("refuses a layout of the wrong shape", async () => {
    await project(2);
    await arrangeAll(1);
    await expect(
      restoreLayout(storage, "Trip", { system: "nope", frames: { "IMG_1.jpg": {}, "IMG_2.jpg": {} } } as never),
    ).rejects.toMatchObject({ kind: "invalid" });
  });
});

describe("changeSettings (M13, M14, M14b, M58, M59)", () => {
  it("a DPI change is saved; the layout stays as it is", async () => {
    await project(6);
    const layout = await arrangeAll(1);
    const result = await changeSettings(storage, "Trip", settings({ dpi: 150 }), { seed: 2 });
    expect(result).toEqual({ status: "saved", name: "Trip", rearranged: false });
    expect(await storage.readSettings("Trip")).toEqual(settings({ dpi: 150 }));
    expect(await storage.readLayout("Trip")).toEqual(layout);
  });

  it("a same-ratio size change (64 × 48 → 32 × 24 cm) or a unit change keeps the layout", async () => {
    await project(6);
    const layout = await arrangeAll(1);
    expect(await changeSettings(storage, "Trip", settings({ width: 32, height: 24 }), { seed: 2 })).toMatchObject({
      status: "saved",
    });
    expect(
      await changeSettings(storage, "Trip", settings({ width: 3780, height: 2835, unit: "px" }), { seed: 2 }),
    ).toMatchObject({ status: "saved" });
    expect(await storage.readSettings("Trip")).toMatchObject({ width: 3780, height: 2835, unit: "px" });
    expect(await storage.readLayout("Trip")).toEqual(layout);
  });

  it("an order change is saved; the current layout stays (M59)", async () => {
    await project(6);
    const layout = await arrangeAll(1);
    expect(await changeSettings(storage, "Trip", settings({ order: "free" }), { seed: 2 })).toEqual({
      status: "saved",
      name: "Trip",
      rearranged: false,
    });
    expect(await storage.readSettings("Trip")).toMatchObject({ order: "free" });
    expect(await storage.readLayout("Trip")).toEqual(layout);
  });

  it("a layout system change with a layout asks first: nothing saved (M58)", async () => {
    await project(6);
    const layout = await arrangeAll(1);
    expect(await changeSettings(storage, "Trip", settings({ layoutSystem: "slicing" }), { seed: 2 })).toEqual({
      status: "system",
    });
    expect(await storage.readSettings("Trip")).toEqual(settings());
    expect(await storage.readLayout("Trip")).toEqual(layout);
  });

  it("a layout system change confirmed: saved, rebuilt with the new system; the old layout and system come back for undo (M58, M45)", async () => {
    await project(12);
    const before = (await addToCollage(storage, "Trip", ["IMG_1.jpg", "IMG_2.jpg", "IMG_3.jpg", "IMG_4.jpg", "IMG_5.jpg", "IMG_6.jpg"], 1))!;
    const result = await changeSettings(storage, "Trip", settings({ layoutSystem: "slicing" }), { seed: 2, rearrange: true });
    expect(result).toEqual({ status: "saved", name: "Trip", rearranged: true, previous: { layout: before, layoutSystem: "pinwheel" } });
    expect(await storage.readSettings("Trip")).toMatchObject({ layoutSystem: "slicing" });
    const after = (await storage.readLayout("Trip"))!;
    expect(after.system).toBe("slicing");
    expect(Object.keys(after.frames).sort()).toEqual(Object.keys(before.frames).sort());
  });

  it("a layout system change without a layout is just saved (M58)", async () => {
    await project(6);
    expect(await changeSettings(storage, "Trip", settings({ layoutSystem: "slicing" }), { seed: 2 })).toEqual({
      status: "saved",
      name: "Trip",
      rearranged: false,
    });
    expect(await storage.readSettings("Trip")).toMatchObject({ layoutSystem: "slicing" });
    expect(await storage.readLayout("Trip")).toBeNull();
  });

  it("a ratio change with a layout asks first: nothing saved (M14)", async () => {
    await project(6);
    const layout = await arrangeAll(1);
    expect(await changeSettings(storage, "Trip", settings({ width: 50, height: 50 }), { seed: 2 })).toEqual({
      status: "ratio",
    });
    expect(await storage.readSettings("Trip")).toEqual(settings());
    expect(await storage.readLayout("Trip")).toEqual(layout);
  });

  it("a ratio change confirmed with Rearrange: saved, and the whole layout rebuilt on the new canvas (M14, M31)", async () => {
    await project(6);
    const before = (await arrangeAll(1))!;
    const result = await changeSettings(storage, "Trip", settings({ width: 50, height: 50 }), { seed: 2, rearrange: true });
    expect(result).toEqual({ status: "saved", name: "Trip", rearranged: true });
    expect(await storage.readSettings("Trip")).toMatchObject({ width: 50, height: 50 });
    const after = (await storage.readLayout("Trip"))!;
    expect(after).not.toEqual(before);
    expect(Object.keys(after.frames).sort()).toEqual(Object.keys(before.frames).sort());
    // Every frame fills the square canvas: the areas add up to 1.
    const area = Object.values(after.frames).reduce((sum, f) => sum + f.w * f.h, 0);
    expect(area).toBeCloseTo(1, 6);
  });

  it("a ratio change without a layout is just saved", async () => {
    await project(6);
    expect(await changeSettings(storage, "Trip", settings({ width: 50, height: 50 }), { seed: 2 })).toEqual({
      status: "saved",
      name: "Trip",
      rearranged: false,
    });
    expect(await storage.readLayout("Trip")).toBeNull();
  });

  it("a new name renames the folder; settings.json has the new name (M13)", async () => {
    await project(2);
    const layout = await arrangeAll(1);
    const result = await changeSettings(storage, "Trip", settings({ name: "  Summer  " }), { seed: 2 });
    expect(result).toEqual({ status: "saved", name: "Summer", rearranged: false });
    await expect(stat(join(root, "Trip"))).rejects.toThrow();
    expect(await storage.readSettings("Summer")).toEqual(settings({ name: "Summer" }));
    expect(await storage.readLayout("Summer")).toEqual(layout);
    expect(await storage.readPhotos("Summer")).toHaveLength(2);
  });

  it("a name that breaks a rule: the rule, nothing saved (M3)", async () => {
    await project(2);
    await storage.createProject(settings({ name: "Other" }));
    for (const [name, rule] of [
      ["", "required"],
      ["other", "unique"],
      ["a/b", "forbidden"],
    ] as const) {
      expect(await changeSettings(storage, "Trip", settings({ name, dpi: 150 }), { seed: 2 })).toEqual({
        status: "bad-name",
        rule,
      });
    }
    expect(await storage.readSettings("Trip")).toEqual(settings());
  });

  it("values that don't fit settings.json are refused: invalid, nothing saved", async () => {
    await project(2);
    await expect(changeSettings(storage, "Trip", settings({ width: -1 }), { seed: 2 })).rejects.toMatchObject({
      kind: "invalid",
    });
    await expect(changeSettings(storage, "Trip", settings({ width: -1, name: "New" }), { seed: 2 })).rejects.toMatchObject({
      kind: "invalid",
    });
    expect(await storage.readSettings("Trip")).toEqual(settings());
  });

  it("an unknown project is not-found", async () => {
    await expect(changeSettings(storage, "Nope", settings({ name: "Nope" }), { seed: 2 })).rejects.toMatchObject({
      kind: "not-found",
    });
  });
});
