import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createStorage, type Settings, type Storage } from "@/lib/storage";
import { exportFileName, exportProblem, exportProject, exportWriteBytes, framePixels } from "./index";

describe("exportFileName (M49)", () => {
  it("is exported_YYYY-MM-DD_HH-mm.jpg in local time, zero-padded", () => {
    expect(exportFileName(new Date(2026, 11, 10, 14, 32, 59))).toBe("exported_2026-12-10_14-32.jpg");
    expect(exportFileName(new Date(2027, 0, 5, 9, 4))).toBe("exported_2027-01-05_09-04.jpg");
  });
});

describe("framePixels", () => {
  it("rounds the frame's edges, so neighbouring frames share an edge: no gap, no overlap (M48)", () => {
    const canvas = { width: 7559, height: 5669 };
    const a = framePixels({ x: 0, y: 0, w: 1 / 3, h: 1, cropX: 0.5, cropY: 0.5 }, canvas);
    const b = framePixels({ x: 1 / 3, y: 0, w: 2 / 3, h: 0.5, cropX: 0.5, cropY: 0.5 }, canvas);
    const c = framePixels({ x: 1 / 3, y: 0.5, w: 2 / 3, h: 0.5, cropX: 0.5, cropY: 0.5 }, canvas);
    expect(a).toEqual({ left: 0, top: 0, width: 2520, height: 5669 });
    expect(b.left).toBe(a.left + a.width);
    expect(b.left + b.width).toBe(7559);
    expect(c.top).toBe(b.top + b.height);
    expect(c.top + c.height).toBe(5669);
  });
});

describe("exportProject (M47–M49)", () => {
  let root: string;
  let storage: Storage;
  const settings = (over: Partial<Settings> = {}): Settings => ({
    name: "A",
    width: 64,
    height: 48,
    unit: "cm",
    dpi: 300,
    layoutSystem: "slicing",
    order: "filename",
    ...over,
  });
  const NOW = new Date(2026, 11, 10, 14, 32);

  /** A photo of one colour, stored with its thumbnail (the thumbnail is black, so a wrong read shows). */
  async function addPhoto(name: string, width: number, height: number, colour: { r: number; g: number; b: number }) {
    const source = await sharp({ create: { width, height, channels: 3, background: colour } }).jpeg({ quality: 100 }).toBuffer();
    const thumbnail = await sharp({ create: { width: 8, height: 8, channels: 3, background: "black" } }).jpeg().toBuffer();
    await storage.savePhoto("A", { name, source, thumbnail, width, height });
  }

  /** Two photos side by side: red on the left, blue on the right. */
  async function twoPhotos(over: Partial<Settings> = {}) {
    await storage.createProject(settings(over));
    await addPhoto("red.jpg", 300, 400, { r: 255, g: 0, b: 0 });
    await addPhoto("blue.jpg", 400, 300, { r: 0, g: 0, b: 255 });
    await storage.writeLayout("A", {
      system: "slicing",
      frames: {
        "red.jpg": { x: 0, y: 0, w: 0.4, h: 1, cropX: 0.5, cropY: 0.5 },
        "blue.jpg": { x: 0.4, y: 0, w: 0.6, h: 1, cropX: 0.5, cropY: 0.5 },
      },
      data: {},
    });
  }

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "collage-export-"));
    storage = createStorage(root);
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("writes exports/exported_<date>_<time>.jpg at the full pixel size, with the DPI in the file", async () => {
    await twoPhotos();
    expect(await exportProject(storage, "A", NOW)).toEqual({ ok: true, file: "exported_2026-12-10_14-32.jpg" });
    expect(await readdir(join(root, "A", "exports"))).toEqual(["exported_2026-12-10_14-32.jpg"]);
    const meta = await sharp(await readFile(join(root, "A", "exports", "exported_2026-12-10_14-32.jpg"))).metadata();
    expect(meta).toMatchObject({ format: "jpeg", width: 7559, height: 5669, density: 300, space: "srgb" });
  }, 30_000);

  it("draws a known 2-photo layout from the originals: the expected colour at each frame's centre", async () => {
    await twoPhotos({ width: 500, height: 200, unit: "px", dpi: 150 });
    await exportProject(storage, "A", NOW);
    const jpg = await readFile(join(root, "A", "exports", "exported_2026-12-10_14-32.jpg"));
    const { data, info } = await sharp(jpg).raw().toBuffer({ resolveWithObject: true });
    expect(info).toMatchObject({ width: 500, height: 200 });
    const at = (x: number, y: number) => Array.from(data.subarray((y * 500 + x) * 3, (y * 500 + x) * 3 + 3));
    const near = (actual: number[], expected: number[]) =>
      actual.forEach((v, i) => expect(Math.abs(v - expected[i]), `${actual} ≈ ${expected}`).toBeLessThan(12));
    near(at(100, 100), [255, 0, 0]); // red frame: 0–200 px
    near(at(350, 100), [0, 0, 255]); // blue frame: 200–500 px
    near(at(5, 5), [255, 0, 0]); // no margin
    near(at(495, 195), [0, 0, 255]);
    expect((await sharp(jpg).metadata()).density).toBe(150);
  });

  it("keeps earlier exports (M49)", async () => {
    await twoPhotos({ width: 100, height: 50, unit: "px" });
    await exportProject(storage, "A", NOW);
    await exportProject(storage, "A", new Date(2026, 11, 10, 15, 0));
    expect((await readdir(join(root, "A", "exports"))).sort()).toEqual([
      "exported_2026-12-10_14-32.jpg",
      "exported_2026-12-10_15-00.jpg",
    ]);
  });

  it("latestOnly (hosted mode, M94): a new export deletes the previous one once it's saved", async () => {
    await twoPhotos({ width: 100, height: 50, unit: "px" });
    await exportProject(storage, "A", NOW, { latestOnly: true });
    expect(await exportProject(storage, "A", NOW, { latestOnly: true })).toEqual({ ok: true, file: "exported_2026-12-10_14-32_2.jpg" });
    expect(await readdir(join(root, "A", "exports"))).toEqual(["exported_2026-12-10_14-32_2.jpg"]);
    await exportProject(storage, "A", new Date(2026, 11, 10, 15, 0), { latestOnly: true });
    expect(await readdir(join(root, "A", "exports"))).toEqual(["exported_2026-12-10_15-00.jpg"]);
    expect(await storage.lastExport("A")).toBe("exported_2026-12-10_15-00.jpg");
  });

  it("latestOnly: a refused export deletes nothing", async () => {
    await twoPhotos({ width: 100, height: 50, unit: "px" });
    await exportProject(storage, "A", NOW, { latestOnly: true });
    await storage.writeLayout("A", null);
    expect(await exportProject(storage, "A", NOW, { latestOnly: true })).toEqual({ ok: false, reason: "no-layout" });
    expect(await readdir(join(root, "A", "exports"))).toEqual(["exported_2026-12-10_14-32.jpg"]);
  });

  it("refuses a project over the size or DPI limits, writes nothing (M68, M69)", async () => {
    await twoPhotos({ width: 100, height: 50, unit: "px", dpi: 600 });
    expect(await exportProject(storage, "A", NOW, { maxExportMp: 43 })).toEqual({ ok: false, reason: "too-big" });
    await storage.writeSettings("A", settings({ width: 100, height: 70, unit: "cm", dpi: 300 }));
    expect(await exportProject(storage, "A", NOW, { maxExportMp: 43 })).toEqual({ ok: false, reason: "too-big" });
    expect(await readdir(join(root, "A", "exports"))).toEqual([]);
  });

  it("refuses a project without a layout (M52); an unknown project is a not-found StorageError", async () => {
    await storage.createProject(settings());
    expect(await exportProject(storage, "A", NOW)).toEqual({ ok: false, reason: "no-layout" });
    await expect(exportProject(storage, "Nope", NOW)).rejects.toMatchObject({ kind: "not-found" });
  });

  it("exportProblem tells before queueing: none, no layout, too big; an unknown project is not found (M52, M68, M72)", async () => {
    await storage.createProject(settings());
    expect(await exportProblem(storage, "A", { maxExportMp: 43 })).toBe("no-layout");
    await twoPhotos();
    expect(await exportProblem(storage, "A", { maxExportMp: 43 })).toBeNull();
    await storage.writeSettings("A", settings({ dpi: 600 }));
    expect(await exportProblem(storage, "A", { maxExportMp: 43 })).toBe("too-big");
    await expect(exportProblem(storage, "Nope")).rejects.toMatchObject({ kind: "not-found" });
    expect(await readdir(join(root, "A", "exports"))).toEqual([]);
  });

  describe("project storage limit (M76)", () => {
    const MB = 1_000_000;
    const using = (bytes: number): Storage => ({ ...storage, projectSize: async () => ({ bytes, photos: {} }) });
    const small = { width: 100, height: 50, unit: "px" } as const;

    it("refuses when the project is already full: nothing written", async () => {
      await twoPhotos(small);
      expect(await exportProblem(using(20 * MB), "A", { maxProjectMb: 20 })).toBe("project-full");
      expect(await exportProject(using(21 * MB), "A", NOW, { maxProjectMb: 20 })).toEqual({ ok: false, reason: "project-full" });
      expect(await readdir(join(root, "A", "exports"))).toEqual([]);
    });

    it("exports while the project is under its limit", async () => {
      await twoPhotos(small);
      expect(await exportProblem(using(20 * MB - 1), "A", { maxProjectMb: 20 })).toBeNull();
      expect(await exportProject(using(20 * MB - 1), "A", NOW, { maxProjectMb: 20 })).toMatchObject({ ok: true });
    });

    it("comes before the disk check; no layout and too big come first", async () => {
      await storage.createProject(settings());
      expect(await exportProblem(using(99 * MB), "A", { maxProjectMb: 20 })).toBe("no-layout");
      await twoPhotos(small);
      const both: Storage = { ...using(99 * MB), freeSpace: async () => 0 };
      expect(await exportProblem(both, "A", { maxProjectMb: 20, minFreeDiskMb: 1000 })).toBe("project-full");
    });
  });

  describe("disk-space guard (M75)", () => {
    const MB = 1_000_000;
    const withFree = (free: number): Storage => ({ ...storage, freeSpace: async () => free });
    const small = { width: 100, height: 50, unit: "px" } as const;

    it("refuses when free space minus the export is under the limit: nothing written", async () => {
      await twoPhotos(small);
      const free = 1000 * MB + exportWriteBytes({ width: 100, height: 50 }) - 1;
      expect(await exportProblem(withFree(free), "A", { minFreeDiskMb: 1000 })).toBe("disk-full");
      expect(await exportProject(withFree(free), "A", NOW, { minFreeDiskMb: 1000 })).toEqual({ ok: false, reason: "disk-full" });
      expect(await readdir(join(root, "A", "exports"))).toEqual([]);
    });

    it("exports when enough space is left after the file is written", async () => {
      await twoPhotos(small);
      const free = 1000 * MB + exportWriteBytes({ width: 100, height: 50 });
      expect(await exportProblem(withFree(free), "A", { minFreeDiskMb: 1000 })).toBeNull();
      expect(await exportProject(withFree(free), "A", NOW, { minFreeDiskMb: 1000 })).toMatchObject({ ok: true });
    });

    it("no layout or too big comes first: the disk isn't the reason then", async () => {
      await storage.createProject(settings());
      expect(await exportProblem(withFree(0), "A", { minFreeDiskMb: 1000 })).toBe("no-layout");
    });
  });
});

describe("exportWriteBytes (M75)", () => {
  it("counts one byte per canvas pixel: more than a quality-95 JPG of photos takes", () => {
    expect(exportWriteBytes({ width: 7559, height: 5669 })).toBe(7559 * 5669);
  });
});
