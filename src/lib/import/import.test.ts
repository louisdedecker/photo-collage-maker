import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crc32 } from "node:zlib";
import sharp from "sharp";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createStorage, type Settings, type Storage } from "@/lib/storage";
import { importPhotos, importWriteBytes, type DroppedFile } from "./index";

let root: string;
let storage: Storage;
const project = "Test";

const settings: Settings = {
  name: project,
  width: 64,
  height: 48,
  unit: "cm",
  dpi: 300,
  layoutSystem: "pinwheel",
  order: "filename",
};

/** Fixture images, made once: a JPG stored 1200 × 900 with EXIF orientation 6 (shown 900 × 1200), a wide PNG, a small WebP, a HEIC. */
const fixtures = {} as Record<"rotatedJpg" | "png" | "webp" | "heic" | "txt" | "hugePng", Uint8Array>;

/**
 * A tiny PNG whose header declares `width` × `height`: its IHDR is rewritten (with a new CRC) but its
 * pixel data stays 1 × 1, so decoding it would fail. Only a check on the header can tell its size.
 */
async function pngDeclaring(width: number, height: number): Promise<Uint8Array> {
  const png = Buffer.from(await image(1, 1).png().toBuffer());
  // 8-byte signature, then IHDR: length (4), type (4), width (4), height (4), …, CRC over type + data.
  png.writeUInt32BE(width, 16);
  png.writeUInt32BE(height, 20);
  png.writeUInt32BE(crc32(png.subarray(12, 29)), 29);
  return png;
}

function image(width: number, height: number) {
  return sharp({ create: { width, height, channels: 3, background: { r: 120, g: 160, b: 200 } } });
}

beforeAll(async () => {
  fixtures.rotatedJpg = await image(1200, 900).jpeg().withMetadata({ orientation: 6 }).toBuffer();
  fixtures.png = await image(1600, 400).png().toBuffer();
  fixtures.webp = await image(300, 200).webp().toBuffer();
  fixtures.heic = await readFile(join(__dirname, "fixtures", "photo.heic"));
  fixtures.txt = Buffer.from("not a photo");
  fixtures.hugePng = await pngDeclaring(50_000, 50_000);
});

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "collage-import-"));
  storage = createStorage(root);
  await storage.createProject(settings);
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const file = (name: string, data: Uint8Array): DroppedFile => ({ name, data });
const run = (
  files: DroppedFile[],
  options: { maxPhotos?: number; maxPhotoMb?: number; maxPhotoMp?: number; overwrite?: string[] } = {},
) =>
  importPhotos(storage, project, files, {
    maxPhotos: options.maxPhotos ?? 100,
    maxPhotoMb: options.maxPhotoMb,
    maxPhotoMp: options.maxPhotoMp,
    overwrite: options.overwrite,
  });

const projectFile = (...parts: string[]) => join(root, project, ...parts);
const listFolder = async (folder: string) => (await readdir(projectFile(folder))).sort();

describe("importPhotos", () => {
  it("stores the original unchanged, a thumbnail and the size after EXIF orientation (M20, M21)", async () => {
    const result = await run([file("IMG_1.jpg", fixtures.rotatedJpg)]);
    expect(result).toEqual({ ok: true, imported: ["IMG_1.jpg"], duplicates: [], skipped: 0 });

    expect(Buffer.compare(await readFile(projectFile("sources", "IMG_1.jpg")), Buffer.from(fixtures.rotatedJpg))).toBe(0);
    const thumb = await sharp(await readFile(projectFile("thumbnails", "IMG_1.jpg"))).metadata();
    expect([thumb.format, thumb.width, thumb.height]).toEqual(["jpeg", 600, 800]);
    expect(thumb.orientation ?? 1).toBe(1);
    expect(await storage.readPhotos(project)).toEqual([{ id: "IMG_1.jpg", width: 900, height: 1200 }]);
  });

  it("imports PNG and WebP; thumbnails are ~800 px on the long side, never enlarged", async () => {
    const result = await run([file("wide.png", fixtures.png), file("small.webp", fixtures.webp)]);
    expect(result).toMatchObject({ ok: true, imported: ["wide.png", "small.webp"] });

    const wide = await sharp(await readFile(projectFile("thumbnails", "wide.png"))).metadata();
    expect([wide.format, wide.width, wide.height]).toEqual(["png", 800, 200]);
    const small = await sharp(await readFile(projectFile("thumbnails", "small.webp"))).metadata();
    expect([small.format, small.width, small.height]).toEqual(["webp", 300, 200]);
    expect(await storage.readPhotos(project)).toEqual([
      { id: "wide.png", width: 1600, height: 400 },
      { id: "small.webp", width: 300, height: 200 },
    ]);
  });

  it("converts HEIC to JPG and stores the JPG as the original (M19)", async () => {
    const result = await run([file("IMG_2.HEIC", fixtures.heic)]);
    expect(result).toMatchObject({ ok: true, imported: ["IMG_2.jpg"] });
    expect(await listFolder("sources")).toEqual(["IMG_2.jpg"]);
    const source = await sharp(await readFile(projectFile("sources", "IMG_2.jpg"))).metadata();
    expect([source.format, source.width, source.height]).toEqual(["jpeg", 120, 80]);
    expect(await storage.readPhotos(project)).toEqual([{ id: "IMG_2.jpg", width: 120, height: 80 }]);
  });

  it("skips files that aren't JPG, PNG, WebP or HEIC, and counts them (M18)", async () => {
    const result = await run([
      file("notes.txt", fixtures.txt),
      file("IMG_1.jpg", fixtures.rotatedJpg),
      file("broken.jpg", fixtures.txt),
      file("._IMG_1.jpg", fixtures.rotatedJpg),
      file("clip.mov", fixtures.txt),
    ]);
    expect(result).toEqual({ ok: true, imported: ["IMG_1.jpg"], duplicates: [], skipped: 4 });
    expect(await listFolder("sources")).toEqual(["IMG_1.jpg"]);
    expect(await listFolder("thumbnails")).toEqual(["IMG_1.jpg"]);
  });

  it("skips a file whose name isn't plain (M74): '..' or NUL in it, instead of failing the import", async () => {
    const result = await run([file("IMG..1.jpg", fixtures.webp), file("IMG\0.jpg", fixtures.webp), file("IMG_1.jpg", fixtures.webp)]);
    expect(result).toEqual({ ok: true, imported: ["IMG_1.jpg"], duplicates: [], skipped: 2 });
    expect(await listFolder("sources")).toEqual(["IMG_1.jpg"]);
  });

  it("keeps only the file name of a file from a folder", async () => {
    const result = await run([file("holiday/day 1/IMG_1.jpg", fixtures.webp)]);
    expect(result).toMatchObject({ ok: true, imported: ["IMG_1.jpg"] });
  });

  it("renames the later of two photos with the same stored name in one drop: -2, -3 (M23b)", async () => {
    const result = await run([
      file("a/IMG_1.jpg", fixtures.webp),
      file("b/IMG_1.jpg", fixtures.webp),
      file("IMG_1.heic", fixtures.heic),
      file("IMG_1-2.jpg", fixtures.webp),
    ]);
    expect(result).toEqual({
      ok: true,
      imported: ["IMG_1.jpg", "IMG_1-3.jpg", "IMG_1-4.jpg", "IMG_1-2.jpg"],
      duplicates: [],
      skipped: 0,
    });
    expect(await listFolder("sources")).toEqual(["IMG_1-2.jpg", "IMG_1-3.jpg", "IMG_1-4.jpg", "IMG_1.jpg"]);
  });

  it("reports a name already in the project as a duplicate and doesn't write it (M23)", async () => {
    await run([file("IMG_1.jpg", fixtures.rotatedJpg)]);
    const result = await run([file("x/IMG_1.jpg", fixtures.webp), file("IMG_1.heic", fixtures.heic), file("IMG_3.png", fixtures.png)]);
    expect(result).toEqual({
      ok: true,
      imported: ["IMG_1-2.jpg", "IMG_3.png"],
      duplicates: [{ file: "x/IMG_1.jpg", name: "IMG_1.jpg" }],
      skipped: 0,
    });
    expect(Buffer.compare(await readFile(projectFile("sources", "IMG_1.jpg")), Buffer.from(fixtures.rotatedJpg))).toBe(0);
  });

  it("compares names after HEIC conversion and ignoring case (M23)", async () => {
    await run([file("IMG_1.jpg", fixtures.rotatedJpg)]);
    expect(await run([file("IMG_1.heic", fixtures.heic)])).toMatchObject({
      duplicates: [{ file: "IMG_1.heic", name: "IMG_1.jpg" }],
      imported: [],
    });
    expect(await run([file("img_1.JPG", fixtures.webp)])).toMatchObject({
      duplicates: [{ file: "img_1.JPG", name: "IMG_1.jpg" }],
      imported: [],
    });
  });

  it("overwrites a duplicate on request: new original, thumbnail and size, under the existing name (M23)", async () => {
    await run([file("IMG_1.jpg", fixtures.rotatedJpg)]);
    const result = await run([file("IMG_1.heic", fixtures.heic)], { overwrite: ["IMG_1.jpg"] });
    expect(result).toEqual({ ok: true, imported: ["IMG_1.jpg"], duplicates: [], skipped: 0 });
    expect(await listFolder("sources")).toEqual(["IMG_1.jpg"]);
    expect(await storage.readPhotos(project)).toEqual([{ id: "IMG_1.jpg", width: 120, height: 80 }]);
    const thumb = await sharp(await readFile(projectFile("thumbnails", "IMG_1.jpg"))).metadata();
    expect([thumb.width, thumb.height]).toEqual([120, 80]);
  });

  it("refuses the whole drop when it would go over the limit, and says how many still fit (M24)", async () => {
    await run([file("IMG_1.jpg", fixtures.webp), file("IMG_2.jpg", fixtures.webp)], { maxPhotos: 4 });
    const result = await run(
      [file("IMG_3.jpg", fixtures.webp), file("IMG_4.jpg", fixtures.webp), file("IMG_5.jpg", fixtures.webp), file("a.txt", fixtures.txt)],
      { maxPhotos: 4 },
    );
    expect(result).toEqual({ ok: false, reason: "limit", limit: 4, fit: 2, photos: 3, skipped: 1 });
    expect(await listFolder("sources")).toEqual(["IMG_1.jpg", "IMG_2.jpg"]);
  });

  it("fills the project up to the limit exactly; duplicates don't count as new photos", async () => {
    await run([file("IMG_1.jpg", fixtures.webp)], { maxPhotos: 2 });
    const result = await run([file("IMG_1.jpg", fixtures.webp), file("IMG_2.jpg", fixtures.webp)], { maxPhotos: 2 });
    expect(result).toMatchObject({ ok: true, imported: ["IMG_2.jpg"], duplicates: [{ name: "IMG_1.jpg" }] });
    expect(await run([file("IMG_3.jpg", fixtures.webp)], { maxPhotos: 2 })).toMatchObject({ ok: false, fit: 0, photos: 1 });
  });

  it("skips a file over the size limit before reading it, counted apart from unsupported files (M18b)", async () => {
    // 1 MB = 1,000,000 bytes, as Finder shows sizes; the content doesn't matter, it's never read.
    const big = new Uint8Array(1_000_001);
    const result = await run([file("big.jpg", big), file("IMG_1.jpg", fixtures.webp), file("notes.txt", fixtures.txt)], {
      maxPhotoMb: 1,
    });
    expect(result).toEqual({
      ok: true,
      imported: ["IMG_1.jpg"],
      duplicates: [],
      skipped: 1,
      tooBig: { files: 1, limitMb: 1 },
    });
    expect(await listFolder("sources")).toEqual(["IMG_1.jpg"]);
  });

  it("imports a photo exactly at the size limit; one byte over is skipped (M18b)", async () => {
    const limitMb = fixtures.webp.length / 1_000_000;
    expect(await run([file("at.webp", fixtures.webp)], { maxPhotoMb: limitMb })).toEqual({
      ok: true,
      imported: ["at.webp"],
      duplicates: [],
      skipped: 0,
    });
    const over = (fixtures.webp.length - 1) / 1_000_000;
    expect(await run([file("over.webp", fixtures.webp)], { maxPhotoMb: over })).toMatchObject({
      imported: [],
      tooBig: { files: 1 },
    });
  });

  it("doesn't count files over the size limit against the photo limit (M18b, M24)", async () => {
    const big = new Uint8Array(1_000_001);
    const result = await run([file("big1.jpg", big), file("big2.jpg", big), file("IMG_1.jpg", fixtures.webp)], {
      maxPhotos: 1,
      maxPhotoMb: 1,
    });
    expect(result).toMatchObject({ ok: true, imported: ["IMG_1.jpg"], tooBig: { files: 2, limitMb: 1 } });
  });

  it("says how many files were too big when it refuses a drop over the photo limit (M18b, M24)", async () => {
    const big = new Uint8Array(1_000_001);
    const result = await run([file("big.jpg", big), file("IMG_1.jpg", fixtures.webp), file("IMG_2.jpg", fixtures.webp)], {
      maxPhotos: 1,
      maxPhotoMb: 1,
    });
    expect(result).toEqual({
      ok: false,
      reason: "limit",
      limit: 1,
      fit: 1,
      photos: 2,
      skipped: 0,
      tooBig: { files: 1, limitMb: 1 },
    });
  });

  it("skips a small file declaring a huge size from its header, without decoding it (M70)", async () => {
    expect(fixtures.hugePng.length).toBeLessThan(1_000);
    const result = await run([file("huge.png", fixtures.hugePng), file("IMG_1.jpg", fixtures.webp)], { maxPhotoMp: 100 });
    // Decoded, the forged file would fail and count as `skipped`; the header check counts it apart.
    expect(result).toEqual({
      ok: true,
      imported: ["IMG_1.jpg"],
      duplicates: [],
      skipped: 0,
      tooManyPixels: { files: 1, limitMp: 100 },
    });
    expect(await listFolder("sources")).toEqual(["IMG_1.jpg"]);
    expect(await listFolder("thumbnails")).toEqual(["IMG_1.jpg"]);
    // Without the limit, the same file is decoded, fails, and is counted as not a photo.
    expect(await run([file("huge2.png", fixtures.hugePng)])).toMatchObject({ imported: [], skipped: 1 });
  });

  it("imports a photo exactly at the pixel limit; one pixel over is skipped (M70)", async () => {
    // wide.png is 1600 × 400 = 640,000 px.
    expect(await run([file("at.png", fixtures.png)], { maxPhotoMp: 0.64 })).toEqual({
      ok: true,
      imported: ["at.png"],
      duplicates: [],
      skipped: 0,
    });
    expect(await run([file("over.png", fixtures.png)], { maxPhotoMp: 0.639999 })).toMatchObject({
      imported: [],
      skipped: 0,
      tooManyPixels: { files: 1, limitMp: 0.639999 },
    });
  });

  it("checks a HEIC on its own size, before converting it (M70)", async () => {
    // photo.heic is 120 × 80 = 9,600 px.
    expect(await run([file("IMG_2.heic", fixtures.heic)], { maxPhotoMp: 0.0096 })).toMatchObject({ imported: ["IMG_2.jpg"] });
    expect(await run([file("IMG_3.heic", fixtures.heic)], { maxPhotoMp: 0.0095 })).toMatchObject({
      imported: [],
      tooManyPixels: { files: 1 },
    });
  });

  it("doesn't count photos over the pixel limit against the photo limit, and names them in a refusal (M70, M24)", async () => {
    const huge = file("huge.png", fixtures.hugePng);
    expect(await run([huge, file("IMG_1.jpg", fixtures.webp)], { maxPhotos: 1, maxPhotoMp: 100 })).toMatchObject({
      ok: true,
      imported: ["IMG_1.jpg"],
      tooManyPixels: { files: 1, limitMp: 100 },
    });
    expect(await run([huge, file("IMG_2.jpg", fixtures.webp)], { maxPhotos: 1, maxPhotoMp: 100 })).toEqual({
      ok: false,
      reason: "limit",
      limit: 1,
      fit: 0,
      photos: 1,
      skipped: 0,
      tooManyPixels: { files: 1, limitMp: 100 },
    });
  });

  it("leaves a file over the size limit unread, so it counts as too big only (M18b, M70)", async () => {
    const result = await run([file("huge.png", fixtures.hugePng)], { maxPhotoMb: fixtures.hugePng.length / 2_000_000, maxPhotoMp: 1 });
    expect(result).toMatchObject({ imported: [], tooBig: { files: 1 } });
    expect(result).not.toHaveProperty("tooManyPixels");
  });

  it("reports progress over the photos it writes: 0 / n first, then one step per photo (M22)", async () => {
    await run([file("IMG_1.jpg", fixtures.webp)]);
    const steps: [number, number][] = [];
    await importPhotos(
      storage,
      project,
      [file("notes.txt", fixtures.txt), file("IMG_1.jpg", fixtures.webp), file("a.webp", fixtures.webp), file("broken.jpg", fixtures.txt)],
      { maxPhotos: 100, onProgress: (done, total) => steps.push([done, total]) },
    );
    expect(steps).toEqual([
      [0, 2],
      [1, 2],
      [2, 2],
    ]);
  });

  it("reports no progress for a refused drop", async () => {
    const steps: number[] = [];
    await importPhotos(storage, project, [file("IMG_1.jpg", fixtures.webp)], { maxPhotos: 0, onProgress: (done) => steps.push(done) });
    expect(steps).toEqual([]);
  });

  describe("disk-space guard (M75)", () => {
    const MB = 1_000_000;
    /** The test storage, with the disk's free space faked. */
    const withFree = (free: number): Storage => ({ ...storage, freeSpace: async () => free });
    const guarded = (free: number, files: DroppedFile[], overwrite?: string[]) =>
      importPhotos(withFree(free), project, files, { maxPhotos: 100, minFreeDiskMb: 1000, overwrite });

    it("refuses the drop when free space minus what it writes is under the limit: nothing written", async () => {
      const steps: number[] = [];
      const result = await importPhotos(withFree(1000 * MB), project, [file("IMG_1.jpg", fixtures.webp), file("a.txt", fixtures.txt)], {
        maxPhotos: 100,
        minFreeDiskMb: 1000,
        onProgress: (done) => steps.push(done),
      });
      expect(result).toEqual({ ok: false, reason: "disk-full", skipped: 1 });
      expect(await listFolder("sources")).toEqual([]);
      expect(await storage.readPhotos(project)).toEqual([]);
      expect(steps).toEqual([]);
    });

    it("imports when enough space is left after the photos are written", async () => {
      const result = await guarded(2000 * MB, [file("IMG_1.jpg", fixtures.webp)]);
      expect(result).toMatchObject({ ok: true, imported: ["IMG_1.jpg"] });
    });

    it("counts only the files it will write: skipped files and duplicates are left out (§6 Disk and project checks)", async () => {
      await run([file("IMG_1.jpg", fixtures.png)]);
      const free = 1000 * MB + importWriteBytes([{ size: fixtures.webp.byteLength, kind: "webp" }]);
      const result = await guarded(free, [file("IMG_1.jpg", fixtures.png), file("IMG_2.jpg", fixtures.webp), file("a.txt", fixtures.txt)]);
      expect(result).toMatchObject({ ok: true, imported: ["IMG_2.jpg"], duplicates: [{ name: "IMG_1.jpg" }], skipped: 1 });
    });

    it("checks an overwrite too", async () => {
      await run([file("IMG_1.jpg", fixtures.webp)]);
      const result = await guarded(1000 * MB, [file("IMG_1.jpg", fixtures.png)], ["IMG_1.jpg"]);
      expect(result).toMatchObject({ ok: false, reason: "disk-full" });
    });

    it("doesn't check the disk for a drop with nothing to write", async () => {
      const result = await guarded(0, [file("a.txt", fixtures.txt)]);
      expect(result).toEqual({ ok: true, imported: [], duplicates: [], skipped: 1 });
    });
  });

  describe("project storage limit (M76)", () => {
    const MB = 1_000_000;
    /** The test storage, with the project's used bytes faked (its photos' own sizes stay real). */
    const using = (bytes: number): Storage => ({
      ...storage,
      projectSize: async (name) => ({ ...(await storage.projectSize(name)), bytes }),
    });

    it("refuses the whole drop when it would take the project over the limit: nothing written, sizes in MB for the message", async () => {
      const steps: number[] = [];
      const used = 20 * MB - fixtures.webp.byteLength + 1;
      const result = await importPhotos(using(used), project, [file("IMG_1.jpg", fixtures.webp), file("a.txt", fixtures.txt)], {
        maxPhotos: 100,
        maxProjectMb: 20,
        onProgress: (done) => steps.push(done),
      });
      expect(result).toEqual({ ok: false, reason: "project-full", limitMb: 20, leftMb: 0, dropMb: 1, skipped: 1 });
      expect(await listFolder("sources")).toEqual([]);
      expect(steps).toEqual([]);
    });

    it("left space is rounded down and the drop up, so the drop never looks like it fits", async () => {
      const used = 20 * MB - 1.5 * MB;
      const big = new Uint8Array(2 * MB);
      big.set(fixtures.webp);
      const result = await importPhotos(using(used), project, [file("IMG_1.webp", big)], { maxPhotos: 100, maxProjectMb: 20 });
      expect(result).toMatchObject({ ok: false, reason: "project-full", leftMb: 1, dropMb: 2 });
    });

    it("imports a drop that fits", async () => {
      const result = await importPhotos(using(0), project, [file("IMG_1.jpg", fixtures.webp)], { maxPhotos: 100, maxProjectMb: 20 });
      expect(result).toMatchObject({ ok: true, imported: ["IMG_1.jpg"] });
    });

    it("counts an overwrite by the size difference, from the original on disk", async () => {
      await run([file("IMG_1.jpg", fixtures.webp)]);
      const limit = 20 * MB;
      const full = (await storage.projectSize(project)).bytes;
      expect(full).toBe(fixtures.webp.byteLength);
      const same = await importPhotos(using(limit), project, [file("IMG_1.jpg", fixtures.webp)], {
        maxPhotos: 100,
        maxProjectMb: 20,
        overwrite: ["IMG_1.jpg"],
      });
      expect(same).toMatchObject({ ok: true, imported: ["IMG_1.jpg"] });
    });
  });
});

describe("importWriteBytes (M75)", () => {
  it("counts each photo's bytes plus room for its thumbnail; a HEIC as three times its size, for the JPG it becomes", () => {
    expect(importWriteBytes([])).toBe(0);
    expect(importWriteBytes([{ size: 4_000_000, kind: "jpeg" }])).toBe(4_000_000 + 1_000_000);
    expect(importWriteBytes([{ size: 2_000_000, kind: "heic" }, { size: 1_000_000, kind: "png" }])).toBe(6_000_000 + 1_000_000 + 2_000_000);
  });
});
