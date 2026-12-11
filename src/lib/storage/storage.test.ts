import { mkdtemp, mkdir, readdir, readFile, rm, stat, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createStorage, DEFAULT_PRESETS, StorageError, type Settings, type Storage } from "./index";

let root: string;
let storage: Storage;

const settings = (name: string): Settings => ({
  name,
  width: 64,
  height: 48,
  unit: "cm",
  dpi: 300,
  layoutSystem: "pinwheel",
  order: "filename",
});

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "collage-storage-"));
  storage = createStorage(root);
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

/** Sets a project folder's and its files' modified time, so list order doesn't depend on timing. */
async function touch(name: string, seconds: number) {
  const dir = join(root, name);
  for (const entry of await readdir(dir)) await utimes(join(dir, entry), seconds, seconds);
  await utimes(dir, seconds, seconds);
}

describe("projects", () => {
  it("creates a project: folder, settings.json and empty sources/, thumbnails/, exports/ (M2)", async () => {
    expect(await storage.createProject(settings("Holiday"))).toEqual({ ok: true, name: "Holiday" });
    const dir = join(root, "Holiday");
    expect((await readdir(dir)).sort()).toEqual(["exports", "settings.json", "sources", "thumbnails"]);
    for (const sub of ["sources", "thumbnails", "exports"]) expect(await readdir(join(dir, sub))).toEqual([]);
    expect(JSON.parse(await readFile(join(dir, "settings.json"), "utf8"))).toEqual(settings("Holiday"));
  });

  it("creates the projects folder when it doesn't exist yet", async () => {
    const nested = createStorage(join(root, "not", "there"));
    expect(await nested.listProjects()).toEqual([]);
    expect((await nested.createProject(settings("A"))).ok).toBe(true);
    expect(await nested.listProjects()).toEqual(["A"]);
  });

  it("trims spaces around a new project's name", async () => {
    expect(await storage.createProject(settings("  Holiday  "))).toEqual({ ok: true, name: "Holiday" });
    expect((await storage.readSettings("Holiday")).name).toBe("Holiday");
  });

  it("refuses to create a project whose name breaks a rule, and says which (M3)", async () => {
    await storage.createProject(settings("Holiday"));
    expect(await storage.createProject(settings(""))).toEqual({ ok: false, rule: "required" });
    expect(await storage.createProject(settings("a/b"))).toEqual({ ok: false, rule: "forbidden" });
    expect(await storage.createProject(settings("a".repeat(101)))).toEqual({ ok: false, rule: "too-long" });
    expect(await storage.createProject(settings("holiday"))).toEqual({ ok: false, rule: "unique" });
    expect(await storage.listProjects()).toEqual(["Holiday"]);
  });

  it("lists project folders, most recently modified first (M1)", async () => {
    for (const name of ["Old", "Newest", "Middle"]) await storage.createProject(settings(name));
    await touch("Old", 1_000);
    await touch("Middle", 2_000);
    await touch("Newest", 3_000);
    expect(await storage.listProjects()).toEqual(["Newest", "Middle", "Old"]);
  });

  it("counts a changed file inside the folder as a modification", async () => {
    for (const name of ["A", "B"]) await storage.createProject(settings(name));
    await touch("A", 1_000);
    await touch("B", 2_000);
    await utimes(join(root, "A", "settings.json"), 3_000, 3_000);
    expect(await storage.listProjects()).toEqual(["A", "B"]);
  });

  it("lists only folders: presets.json, plain files and hidden folders are left out", async () => {
    await storage.createProject(settings("A"));
    await storage.readPresets();
    await writeFile(join(root, "notes.txt"), "x");
    await mkdir(join(root, ".cache"));
    expect(await storage.listProjects()).toEqual(["A"]);
  });

  it("renames a project folder and the name in its settings.json (M4)", async () => {
    await storage.createProject(settings("Holiday"));
    expect(await storage.renameProject("Holiday", "Summer")).toEqual({ ok: true, name: "Summer" });
    expect(await storage.listProjects()).toEqual(["Summer"]);
    expect((await storage.readSettings("Summer")).name).toBe("Summer");
  });

  it("renames with the same rules as create (M3, M4)", async () => {
    await storage.createProject(settings("Holiday"));
    await storage.createProject(settings("Other"));
    expect(await storage.renameProject("Holiday", "")).toEqual({ ok: false, rule: "required" });
    expect(await storage.renameProject("Holiday", "a:b")).toEqual({ ok: false, rule: "forbidden" });
    expect(await storage.renameProject("Holiday", "a".repeat(101))).toEqual({ ok: false, rule: "too-long" });
    expect(await storage.renameProject("Holiday", "OTHER")).toEqual({ ok: false, rule: "unique" });
    expect((await storage.listProjects()).sort()).toEqual(["Holiday", "Other"]);
  });

  it("lets a rename change only the case of a name", async () => {
    await storage.createProject(settings("Holiday"));
    expect(await storage.renameProject("Holiday", "HOLIDAY")).toEqual({ ok: true, name: "HOLIDAY" });
    expect(await storage.listProjects()).toEqual(["HOLIDAY"]);
    expect((await storage.readSettings("HOLIDAY")).name).toBe("HOLIDAY");
  });

  it("deletes a project folder with everything in it (M6)", async () => {
    await storage.createProject(settings("Holiday"));
    await writeFile(join(root, "Holiday", "sources", "IMG_1.jpg"), "x");
    await storage.deleteProject("Holiday");
    expect(await storage.listProjects()).toEqual([]);
    await expect(stat(join(root, "Holiday"))).rejects.toThrow();
  });

  it("refuses a project that doesn't exist, and a name that leaves the projects folder", async () => {
    await expect(storage.readSettings("Nope")).rejects.toMatchObject({ kind: "not-found" });
    await expect(storage.renameProject("Nope", "Other")).rejects.toMatchObject({ kind: "not-found" });
    await expect(storage.deleteProject("Nope")).rejects.toMatchObject({ kind: "not-found" });
    await expect(storage.deleteProject("..")).rejects.toBeInstanceOf(StorageError);
    await expect(storage.readSettings("../x")).rejects.toBeInstanceOf(StorageError);
  });
});

describe("settings.json", () => {
  it("writes and reads settings", async () => {
    await storage.createProject(settings("A"));
    const changed: Settings = { ...settings("A"), width: 4000, height: 3000, unit: "px", dpi: 150, layoutSystem: "slicing", order: "free" };
    await storage.writeSettings("A", changed);
    expect(await storage.readSettings("A")).toEqual(changed);
  });

  it("uses pinwheel and file-name order when settings.json doesn't say (M58, M59)", async () => {
    await storage.createProject(settings("A"));
    await writeFile(join(root, "A", "settings.json"), JSON.stringify({ name: "A", width: 64, height: 48, unit: "cm", dpi: 300 }));
    const read = await storage.readSettings("A");
    expect(read.layoutSystem).toBe("pinwheel");
    expect(read.order).toBe("filename");
  });

  it("rejects a settings.json that isn't JSON", async () => {
    await storage.createProject(settings("A"));
    await writeFile(join(root, "A", "settings.json"), "{ not json");
    await expect(storage.readSettings("A")).rejects.toMatchObject({ kind: "invalid" });
  });

  it("rejects a settings.json with wrong values", async () => {
    await storage.createProject(settings("A"));
    for (const bad of [
      { ...settings("A"), unit: "inch" },
      { ...settings("A"), width: -1 },
      { ...settings("A"), dpi: 0 },
      { ...settings("A"), layoutSystem: "grid" },
      { ...settings("A"), order: "random" },
    ]) {
      await writeFile(join(root, "A", "settings.json"), JSON.stringify(bad));
      await expect(storage.readSettings("A")).rejects.toMatchObject({ kind: "invalid" });
    }
  });

  it("refuses to write invalid settings", async () => {
    await storage.createProject(settings("A"));
    await expect(storage.writeSettings("A", { ...settings("A"), dpi: -3 })).rejects.toMatchObject({ kind: "invalid" });
    expect((await storage.readSettings("A")).dpi).toBe(300);
  });
});

describe("layout.json", () => {
  const layout = {
    system: "slicing" as const,
    frames: {
      "IMG_1.jpg": { x: 0, y: 0, w: 0.5, h: 1, cropX: 0.5, cropY: 0.5 },
      "IMG_2.jpg": { x: 0.5, y: 0, w: 0.5, h: 1, cropX: 0.2, cropY: 0.5 },
    },
    data: { tree: { split: "side-by-side", children: [{ photo: "IMG_1.jpg" }, { photo: "IMG_2.jpg" }] } },
  };

  it("has no layout until one is written", async () => {
    await storage.createProject(settings("A"));
    expect(await storage.readLayout("A")).toBeNull();
  });

  it("writes and reads system, frames and the system's data as they are", async () => {
    await storage.createProject(settings("A"));
    await storage.writeLayout("A", layout);
    expect(await storage.readLayout("A")).toEqual(layout);
  });

  it("writing null clears the layout (an empty collage) and keeps the photo list", async () => {
    await storage.createProject(settings("A"));
    await storage.savePhoto("A", { name: "IMG_1.jpg", source: new Uint8Array([1]), thumbnail: new Uint8Array([1]), width: 4, height: 3 });
    await storage.writeLayout("A", layout);
    await storage.writeLayout("A", null);
    expect(await storage.readLayout("A")).toBeNull();
    expect(await storage.readPhotos("A")).toEqual([{ id: "IMG_1.jpg", width: 4, height: 3 }]);
  });

  it("rejects a layout.json that isn't JSON or doesn't match the shape", async () => {
    await storage.createProject(settings("A"));
    const file = join(root, "A", "layout.json");
    await writeFile(file, "nope");
    await expect(storage.readLayout("A")).rejects.toMatchObject({ kind: "invalid" });
    await writeFile(file, JSON.stringify({ ...layout, system: "grid" }));
    await expect(storage.readLayout("A")).rejects.toMatchObject({ kind: "invalid" });
    await writeFile(file, JSON.stringify({ ...layout, frames: { "IMG_1.jpg": { x: 0, y: 0, w: 1 } } }));
    await expect(storage.readLayout("A")).rejects.toMatchObject({ kind: "invalid" });
  });
});

describe("photos", () => {
  const photo = (name: string, width = 4, height = 3) => ({
    name,
    source: Buffer.from(`source of ${name}`),
    thumbnail: Buffer.from(`thumbnail of ${name}`),
    width,
    height,
  });

  it("has no photos in a new project", async () => {
    await storage.createProject(settings("A"));
    expect(await storage.readPhotos("A")).toEqual([]);
  });

  it("stores the original in sources/, the thumbnail in thumbnails/ and the size in layout.json (M21)", async () => {
    await storage.createProject(settings("A"));
    await storage.savePhoto("A", photo("IMG_1.jpg", 3000, 4000));
    expect(await readFile(join(root, "A", "sources", "IMG_1.jpg"), "utf8")).toBe("source of IMG_1.jpg");
    expect(await readFile(join(root, "A", "thumbnails", "IMG_1.jpg"), "utf8")).toBe("thumbnail of IMG_1.jpg");
    expect(await storage.readPhotos("A")).toEqual([{ id: "IMG_1.jpg", width: 3000, height: 4000 }]);
    expect(JSON.parse(await readFile(join(root, "A", "layout.json"), "utf8"))).toEqual({
      photos: { "IMG_1.jpg": { width: 3000, height: 4000 } },
    });
    expect(await storage.readLayout("A")).toBeNull();
  });

  it("replaces a photo saved under the same name", async () => {
    await storage.createProject(settings("A"));
    await storage.savePhoto("A", photo("IMG_1.jpg", 4, 3));
    await storage.savePhoto("A", { ...photo("IMG_1.jpg", 3, 4), source: Buffer.from("new") });
    expect(await readFile(join(root, "A", "sources", "IMG_1.jpg"), "utf8")).toBe("new");
    expect(await storage.readPhotos("A")).toEqual([{ id: "IMG_1.jpg", width: 3, height: 4 }]);
  });

  it("keeps the photo list when a layout is written, and the layout when a photo is saved", async () => {
    await storage.createProject(settings("A"));
    await storage.savePhoto("A", photo("IMG_1.jpg"));
    const layout = {
      system: "slicing" as const,
      frames: { "IMG_1.jpg": { x: 0, y: 0, w: 1, h: 1, cropX: 0.5, cropY: 0.5 } },
      data: { tree: { photo: "IMG_1.jpg" } },
    };
    await storage.writeLayout("A", layout);
    await storage.savePhoto("A", photo("IMG_2.jpg"));
    expect(await storage.readLayout("A")).toEqual(layout);
    expect((await storage.readPhotos("A")).map((p) => p.id)).toEqual(["IMG_1.jpg", "IMG_2.jpg"]);
  });

  it("refuses a photo name that would leave the project folder", async () => {
    await storage.createProject(settings("A"));
    for (const name of ["", "../x.jpg", "a/b.jpg", "a\\b.jpg", ".hidden.jpg"]) {
      await expect(storage.savePhoto("A", photo(name))).rejects.toMatchObject({ kind: "not-found" });
    }
  });

  it("reads a photo's thumbnail back (M26)", async () => {
    await storage.createProject(settings("A"));
    await storage.savePhoto("A", photo("IMG_1.jpg"));
    expect(Buffer.from(await storage.readThumbnail("A", "IMG_1.jpg")).toString("utf8")).toBe("thumbnail of IMG_1.jpg");
  });

  it("a missing thumbnail is not-found; a name that leaves the folder is not-found", async () => {
    await storage.createProject(settings("A"));
    await expect(storage.readThumbnail("A", "IMG_9.jpg")).rejects.toMatchObject({ kind: "not-found" });
    await expect(storage.readThumbnail("Nope", "IMG_1.jpg")).rejects.toMatchObject({ kind: "not-found" });
    await expect(storage.readThumbnail("A", "../settings.json")).rejects.toMatchObject({ kind: "not-found" });
  });

  it("deletes a photo (M28): original, thumbnail and its entry, and saves the given layout with it", async () => {
    await storage.createProject(settings("A"));
    await storage.savePhoto("A", photo("IMG_1.jpg"));
    await storage.savePhoto("A", photo("IMG_2.jpg"));
    const layout = {
      system: "slicing" as const,
      frames: { "IMG_2.jpg": { x: 0, y: 0, w: 1, h: 1, cropX: 0.5, cropY: 0.5 } },
      data: { tree: { photo: "IMG_2.jpg" } },
    };
    await storage.deletePhoto("A", "IMG_1.jpg", layout);
    expect(await readdir(join(root, "A", "sources"))).toEqual(["IMG_2.jpg"]);
    expect(await readdir(join(root, "A", "thumbnails"))).toEqual(["IMG_2.jpg"]);
    expect((await storage.readPhotos("A")).map((p) => p.id)).toEqual(["IMG_2.jpg"]);
    expect(await storage.readLayout("A")).toEqual(layout);
  });

  it("deleting with no layout leaves layout.json without one", async () => {
    await storage.createProject(settings("A"));
    await storage.savePhoto("A", photo("IMG_1.jpg"));
    await storage.writeLayout("A", {
      system: "slicing",
      frames: { "IMG_1.jpg": { x: 0, y: 0, w: 1, h: 1, cropX: 0.5, cropY: 0.5 } },
      data: null,
    });
    await storage.deletePhoto("A", "IMG_1.jpg", null);
    expect(await storage.readLayout("A")).toBeNull();
    expect(JSON.parse(await readFile(join(root, "A", "layout.json"), "utf8"))).toEqual({ photos: {} });
  });

  it("deleting a photo whose files are already gone still removes its entry", async () => {
    await storage.createProject(settings("A"));
    await storage.savePhoto("A", photo("IMG_1.jpg"));
    await rm(join(root, "A", "thumbnails", "IMG_1.jpg"));
    await storage.deletePhoto("A", "IMG_1.jpg", null);
    expect(await storage.readPhotos("A")).toEqual([]);
    expect(await readdir(join(root, "A", "sources"))).toEqual([]);
  });

  it("deleting a photo that isn't in the project is not-found; a bad name is not-found", async () => {
    await storage.createProject(settings("A"));
    await expect(storage.deletePhoto("A", "IMG_9.jpg", null)).rejects.toMatchObject({ kind: "not-found" });
    await expect(storage.deletePhoto("A", "../settings.json", null)).rejects.toMatchObject({ kind: "not-found" });
    await expect(storage.deletePhoto("Nope", "IMG_1.jpg", null)).rejects.toMatchObject({ kind: "not-found" });
  });

  it("refuses photos for a project that doesn't exist", async () => {
    await expect(storage.savePhoto("Nope", photo("IMG_1.jpg"))).rejects.toMatchObject({ kind: "not-found" });
    await expect(storage.readPhotos("Nope")).rejects.toMatchObject({ kind: "not-found" });
  });
});

describe("sources and exports", () => {
  const photo = (name: string) => ({ name, source: Buffer.from(`source of ${name}`), thumbnail: Buffer.from("t"), width: 4, height: 3 });

  it("reads a photo's original back (M47); missing is not-found, a name that leaves the folder is not-found", async () => {
    await storage.createProject(settings("A"));
    await storage.savePhoto("A", photo("IMG_1.jpg"));
    expect(Buffer.from(await storage.readSource("A", "IMG_1.jpg")).toString("utf8")).toBe("source of IMG_1.jpg");
    await expect(storage.readSource("A", "IMG_9.jpg")).rejects.toMatchObject({ kind: "not-found" });
    await expect(storage.readSource("A", "../settings.json")).rejects.toMatchObject({ kind: "not-found" });
  });

  it("saves an export in exports/ and keeps earlier ones (M49); the same name gets a number", async () => {
    await storage.createProject(settings("A"));
    expect(await storage.saveExport("A", "exported_2026-12-10_14-32.jpg", Buffer.from("one"))).toBe(
      "exported_2026-12-10_14-32.jpg",
    );
    expect(await storage.saveExport("A", "exported_2026-12-10_14-32.jpg", Buffer.from("two"))).toBe(
      "exported_2026-12-10_14-32_2.jpg",
    );
    expect(await storage.saveExport("A", "exported_2026-12-10_14-35.jpg", Buffer.from("three"))).toBe(
      "exported_2026-12-10_14-35.jpg",
    );
    const dir = join(root, "A", "exports");
    expect((await readdir(dir)).sort()).toEqual([
      "exported_2026-12-10_14-32.jpg",
      "exported_2026-12-10_14-32_2.jpg",
      "exported_2026-12-10_14-35.jpg",
    ]);
    expect(await readFile(join(dir, "exported_2026-12-10_14-32.jpg"), "utf8")).toBe("one");
  });

  it("creates exports/ when it is missing; refuses a name that leaves the folder", async () => {
    await storage.createProject(settings("A"));
    await rm(join(root, "A", "exports"), { recursive: true });
    expect(await storage.saveExport("A", "x.jpg", Buffer.from("x"))).toBe("x.jpg");
    await expect(storage.saveExport("A", "../x.jpg", Buffer.from("x"))).rejects.toMatchObject({ kind: "not-found" });
    await expect(storage.saveExport("Nope", "x.jpg", Buffer.from("x"))).rejects.toMatchObject({ kind: "not-found" });
  });
});

describe("latest export only (hosted mode, M94)", () => {
  it("deletes every export but the one named, and nothing else in the project", async () => {
    await storage.createProject(settings("A"));
    await storage.saveExport("A", "exported_2026-12-10_14-32.jpg", Buffer.from("one"));
    await storage.saveExport("A", "exported_2026-12-10_14-32.jpg", Buffer.from("two"));
    await storage.saveExport("A", "exported_2026-12-10_14-35.jpg", Buffer.from("three"));
    await storage.deleteExportsExcept("A", "exported_2026-12-10_14-35.jpg");
    expect(await readdir(join(root, "A", "exports"))).toEqual(["exported_2026-12-10_14-35.jpg"]);
    expect((await readdir(join(root, "A"))).sort()).toEqual(["exports", "settings.json", "sources", "thumbnails"]);
  });

  it("no exports/ folder: nothing to delete; an unknown project or a name that isn't plain: not-found", async () => {
    await storage.createProject(settings("A"));
    await rm(join(root, "A", "exports"), { recursive: true });
    await storage.deleteExportsExcept("A", "x.jpg");
    await expect(storage.deleteExportsExcept("Nope", "x.jpg")).rejects.toMatchObject({ kind: "not-found" });
    await expect(storage.deleteExportsExcept("A", "../x.jpg")).rejects.toMatchObject({ kind: "not-found" });
  });
});

describe("last export and download (M50, M51)", () => {
  it("no export yet: null, also without an exports/ folder", async () => {
    await storage.createProject(settings("A"));
    expect(await storage.lastExport("A")).toBeNull();
    await rm(join(root, "A", "exports"), { recursive: true, force: true });
    expect(await storage.lastExport("A")).toBeNull();
    await expect(storage.lastExport("Nope")).rejects.toMatchObject({ kind: "not-found" });
  });

  it("the latest file in exports/ by modified time; same time: the later name (_10 after _2)", async () => {
    await storage.createProject(settings("A"));
    const dir = join(root, "A", "exports");
    for (const [file, seconds] of [
      ["exported_2026-12-10_14-35.jpg", 100],
      ["exported_2026-12-10_14-32.jpg", 200],
      ["exported_2026-12-10_14-32_2.jpg", 300],
      ["exported_2026-12-10_14-32_10.jpg", 300],
    ] as const) {
      await writeFile(join(dir, file), "x");
      await utimes(join(dir, file), seconds, seconds);
    }
    await mkdir(join(dir, "sub"));
    await writeFile(join(dir, ".DS_Store"), "x");
    expect(await storage.lastExport("A")).toBe("exported_2026-12-10_14-32_10.jpg");
  });

  it("reads an export back; missing is not-found, a name that leaves the folder is not-found", async () => {
    await storage.createProject(settings("A"));
    const file = await storage.saveExport("A", "exported_2026-12-10_14-32.jpg", Buffer.from("jpg"));
    expect(Buffer.from(await storage.readExport("A", file)).toString("utf8")).toBe("jpg");
    await expect(storage.readExport("A", "exported_x.jpg")).rejects.toMatchObject({ kind: "not-found" });
    await expect(storage.readExport("A", "../settings.json")).rejects.toMatchObject({ kind: "not-found" });
    await expect(storage.readExport("Nope", file)).rejects.toMatchObject({ kind: "not-found" });
  });
});

describe("presets.json", () => {
  it("ships the puzzle, A4 and A3 presets, landscape and portrait, at 300 dpi (M9)", () => {
    expect(DEFAULT_PRESETS).toEqual([
      { name: "Puzzle landscape", width: 64, height: 48, unit: "cm", dpi: 300 },
      { name: "Puzzle portrait", width: 48, height: 64, unit: "cm", dpi: 300 },
      { name: "A4 landscape", width: 29.7, height: 21, unit: "cm", dpi: 300 },
      { name: "A4 portrait", width: 21, height: 29.7, unit: "cm", dpi: 300 },
      { name: "A3 landscape", width: 42, height: 29.7, unit: "cm", dpi: 300 },
      { name: "A3 portrait", width: 29.7, height: 42, unit: "cm", dpi: 300 },
    ]);
  });

  it("creates presets.json with the default presets when it's missing", async () => {
    expect(await storage.readPresets()).toEqual(DEFAULT_PRESETS);
    expect(JSON.parse(await readFile(join(root, "presets.json"), "utf8"))).toEqual(DEFAULT_PRESETS);
  });

  it("keeps the saved presets, also when the defaults were deleted", async () => {
    const mine = [{ name: "Small", width: 20, height: 15, unit: "cm" as const, dpi: 300 }];
    await storage.writePresets(mine);
    expect(await storage.readPresets()).toEqual(mine);
    await storage.writePresets([]);
    expect(await storage.readPresets()).toEqual([]);
  });

  it("rejects a presets.json that isn't JSON or has wrong values", async () => {
    await writeFile(join(root, "presets.json"), "[");
    await expect(storage.readPresets()).rejects.toMatchObject({ kind: "invalid" });
    await writeFile(join(root, "presets.json"), JSON.stringify([{ name: "X", width: 1, height: 1, unit: "mm", dpi: 300 }]));
    await expect(storage.readPresets()).rejects.toMatchObject({ kind: "invalid" });
  });

  const small = { name: "Small", width: 20, height: 15, unit: "cm" as const, dpi: 300 };
  const onDisk = async () => JSON.parse(await readFile(join(root, "presets.json"), "utf8"));

  it("saves a new preset after the others in presets.json (M10)", async () => {
    expect(await storage.addPreset({ ...small, name: " Small " })).toEqual({ ok: true, presets: [...DEFAULT_PRESETS, small] });
    expect(await onDisk()).toEqual([...DEFAULT_PRESETS, small]);
  });

  it("refuses an empty or used preset name and writes nothing", async () => {
    expect(await storage.addPreset({ ...small, name: "" })).toEqual({ ok: false, rule: "required" });
    expect(await storage.addPreset({ ...small, name: "puzzle portrait" })).toEqual({ ok: false, rule: "unique" });
    expect(await onDisk()).toEqual(DEFAULT_PRESETS);
  });

  it("rejects preset values that don't fit presets.json", async () => {
    await expect(storage.addPreset({ ...small, dpi: 0 })).rejects.toMatchObject({ kind: "invalid" });
    await expect(storage.addPreset({ ...small, unit: "mm" as "cm" })).rejects.toMatchObject({ kind: "invalid" });
  });

  it("deletes a preset, default ones included (M11)", async () => {
    expect(await storage.deletePreset("Puzzle landscape")).toEqual(DEFAULT_PRESETS.slice(1));
    expect(await onDisk()).toEqual(DEFAULT_PRESETS.slice(1));
    expect(await storage.deletePreset("Nope")).toEqual(DEFAULT_PRESETS.slice(1));
  });

  it("restores the missing default presets in presets.json, never twice (M11b)", async () => {
    await storage.writePresets([small]);
    expect(await storage.restoreDefaultPresets()).toEqual([small, ...DEFAULT_PRESETS]);
    expect(await onDisk()).toEqual([small, ...DEFAULT_PRESETS]);
    expect(await storage.restoreDefaultPresets()).toEqual([small, ...DEFAULT_PRESETS]);
    expect(await onDisk()).toEqual([small, ...DEFAULT_PRESETS]);
  });
});

describe("safe file names (M74)", () => {
  const photo = (name: string) => ({ name, source: Buffer.from(`source of ${name}`), thumbnail: Buffer.from(`thumbnail of ${name}`), width: 4, height: 3 });
  const unsafe = [
    "",
    "../settings.json",
    "..%2Fsettings.json",
    "..",
    "a/../b.jpg",
    ".hidden",
    "/etc/passwd",
    "C:\\Windows\\win.ini",
    "..\\settings.json",
    "IMG\0.jpg",
  ];

  beforeEach(async () => {
    await storage.createProject(settings("A"));
    await storage.savePhoto("A", photo("IMG_1.jpg"));
  });

  it("a thumbnail or original that isn't plain is not-found", async () => {
    for (const name of unsafe) {
      await expect(storage.readThumbnail("A", name), name).rejects.toMatchObject({ kind: "not-found" });
      await expect(storage.readSource("A", name), name).rejects.toMatchObject({ kind: "not-found" });
    }
  });

  it("a thumbnail on disk but not in the project's photo list is not-found", async () => {
    await writeFile(join(root, "A", "thumbnails", "stray.jpg"), "x");
    await expect(storage.readThumbnail("A", "stray.jpg")).rejects.toMatchObject({ kind: "not-found" });
    expect(Buffer.from(await storage.readThumbnail("A", "IMG_1.jpg")).toString("utf8")).toBe("thumbnail of IMG_1.jpg");
  });

  it("an export name that isn't plain, or isn't a file in exports/, is not-found; a real export is served", async () => {
    const file = await storage.saveExport("A", "exported_2026-12-10_14-32.jpg", Buffer.from("jpg"));
    for (const name of [...unsafe, "../../presets.json"]) {
      await expect(storage.readExport("A", name), name).rejects.toMatchObject({ kind: "not-found" });
    }
    await mkdir(join(root, "A", "exports", "sub"));
    await expect(storage.readExport("A", "sub")).rejects.toMatchObject({ kind: "not-found" });
    expect(Buffer.from(await storage.readExport("A", file)).toString("utf8")).toBe("jpg");
  });

  it("a project name that isn't plain is not-found, also for reads", async () => {
    await storage.writePresets(DEFAULT_PRESETS);
    for (const name of ["..", ".", "../A", "A/..", "/tmp", ".hidden", "A\0"]) {
      await expect(storage.readSettings(name), name).rejects.toMatchObject({ kind: "not-found" });
      await expect(storage.readThumbnail(name, "IMG_1.jpg"), name).rejects.toMatchObject({ kind: "not-found" });
      await expect(storage.readExport(name, "presets.json"), name).rejects.toMatchObject({ kind: "not-found" });
    }
  });

  it("storing a photo or export under a name that isn't plain is not-found, nothing written", async () => {
    for (const name of unsafe) {
      await expect(storage.savePhoto("A", photo(name)), name).rejects.toMatchObject({ kind: "not-found" });
      await expect(storage.saveExport("A", name, Buffer.from("x")), name).rejects.toMatchObject({ kind: "not-found" });
    }
    expect((await readdir(join(root, "A"))).sort()).toEqual(["exports", "layout.json", "settings.json", "sources", "thumbnails"]);
  });
});

describe("free space (M75)", () => {
  it("answers the free bytes on the disk holding the projects folder, creating the folder when missing", async () => {
    const nested = createStorage(join(root, "not-yet"));
    const free = await nested.freeSpace();
    expect(Number.isFinite(free)).toBe(true);
    expect(free).toBeGreaterThan(0);
    expect((await stat(join(root, "not-yet"))).isDirectory()).toBe(true);
  });
});

describe("project size (M76)", () => {
  const bytes = (n: number) => new Uint8Array(n);

  it("counts the bytes in sources/ and exports/, not thumbnails or the JSON files; each photo's own size too", async () => {
    await storage.createProject(settings("A"));
    expect(await storage.projectSize("A")).toEqual({ bytes: 0, photos: {} });
    await storage.savePhoto("A", { name: "IMG_1.jpg", source: bytes(300), thumbnail: bytes(50), width: 4, height: 3 });
    await storage.savePhoto("A", { name: "IMG_2.jpg", source: bytes(200), thumbnail: bytes(50), width: 4, height: 3 });
    await storage.saveExport("A", "exported_2026-12-10_14-32.jpg", bytes(1000));
    expect(await storage.projectSize("A")).toEqual({ bytes: 1500, photos: { "IMG_1.jpg": 300, "IMG_2.jpg": 200 } });
  });

  it("is zero for a folder that's missing, and not-found for an unknown project", async () => {
    await storage.createProject(settings("A"));
    await rm(join(root, "A", "exports"), { recursive: true });
    await rm(join(root, "A", "sources"), { recursive: true });
    expect(await storage.projectSize("A")).toEqual({ bytes: 0, photos: {} });
    await expect(storage.projectSize("Nope")).rejects.toMatchObject({ kind: "not-found" });
  });
});

describe("session file (hosted mode, M86)", () => {
  const createdAt = "2026-12-11T10:00:00.000Z";

  it("creates a project with its session.json, written with the project", async () => {
    expect(await storage.createProject(settings("abc"), { session: { createdAt } })).toEqual({ ok: true, name: "abc" });
    expect((await readdir(join(root, "abc"))).sort()).toEqual(["exports", "session.json", "settings.json", "sources", "thumbnails"]);
    expect(await storage.readSession("abc")).toEqual({ createdAt });
  });

  it("a project without session options has no session.json", async () => {
    await storage.createProject(settings("Holiday"));
    expect(await readdir(join(root, "Holiday"))).not.toContain("session.json");
    expect(await storage.readSession("Holiday")).toBeUndefined();
  });

  it("answers undefined for a missing folder or a name that isn't plain", async () => {
    expect(await storage.readSession("nope")).toBeUndefined();
    expect(await storage.readSession("../x")).toBeUndefined();
    expect(await storage.readSession(".hidden")).toBeUndefined();
  });

  it("refuses a session.json with wrong values", async () => {
    await mkdir(join(root, "bad"));
    await writeFile(join(root, "bad", "session.json"), JSON.stringify({ createdAt: "yesterday" }));
    await expect(storage.readSession("bad")).rejects.toMatchObject({ kind: "invalid" });
  });
});
