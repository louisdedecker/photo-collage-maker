/**
 * Limits per session (spec M96): the photo, storage and export size limits count on each session's
 * project, so one full session doesn't refuse another; the queues stay shared by all sessions.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addToCollage } from "@/lib/arrange";
import { exportProblem } from "@/lib/export";
import { importPhotos, type DroppedFile } from "@/lib/import";
import { sharedSlot } from "@/lib/queue";
import { createStorage, type Storage } from "@/lib/storage";
import { createSession } from "./index";

let root: string;
let storage: Storage;
let jpg: Uint8Array;
const clock = { sessionHours: 4 };

const drop = (...names: string[]): DroppedFile[] => names.map((name) => ({ name, data: jpg }));

/** Puts all the session's photos in its collage, so an export only meets the limits. */
async function arrange(id: string): Promise<void> {
  await addToCollage(storage, id, (await storage.readPhotos(id)).map((p) => p.id), 1);
}

beforeAll(async () => {
  jpg = await sharp({ create: { width: 40, height: 30, channels: 3, background: { r: 120, g: 160, b: 200 } } }).jpeg().toBuffer();
});

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "collage-session-limits-"));
  storage = createStorage(root);
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("limits per session (M96)", () => {
  it("the photo limit (M24) counts each session's photos", async () => {
    const [a, b] = [await createSession(storage, clock), await createSession(storage, clock)];
    expect((await importPhotos(storage, a.id, drop("1.jpg", "2.jpg"), { maxPhotos: 2 })).ok).toBe(true);
    expect(await importPhotos(storage, a.id, drop("3.jpg"), { maxPhotos: 2 })).toMatchObject({ ok: false, reason: "limit" });
    expect(await importPhotos(storage, b.id, drop("1.jpg", "2.jpg"), { maxPhotos: 2 })).toMatchObject({ ok: true, imported: ["1.jpg", "2.jpg"] });
  });

  it("the storage limit (M76) counts each session's files", async () => {
    const [a, b] = [await createSession(storage, clock), await createSession(storage, clock)];
    await storage.savePhoto(a.id, { name: "big.jpg", source: new Uint8Array(1_000_000), thumbnail: jpg, width: 4000, height: 3000 });
    expect(await importPhotos(storage, a.id, drop("1.jpg"), { maxPhotos: 100, maxProjectMb: 1 })).toMatchObject({ ok: false, reason: "project-full" });
    expect((await importPhotos(storage, b.id, drop("1.jpg"), { maxPhotos: 100, maxProjectMb: 1 })).ok).toBe(true);
    await Promise.all([arrange(a.id), arrange(b.id)]);
    expect(await exportProblem(storage, a.id, { maxProjectMb: 1 })).toBe("project-full");
    expect(await exportProblem(storage, b.id, { maxProjectMb: 1 })).toBeNull();
  });

  it("the export size limit (M68) reads each session's own settings", async () => {
    const [a, b] = [await createSession(storage, clock), await createSession(storage, clock)];
    for (const { id } of [a, b]) {
      await importPhotos(storage, id, drop("1.jpg"), { maxPhotos: 100 });
      await arrange(id);
    }
    await storage.writeSettings(a.id, { ...(await storage.readSettings(a.id)), width: 200, height: 150 });
    expect(await exportProblem(storage, a.id, { maxExportMp: 43 })).toBe("too-big");
    expect(await exportProblem(storage, b.id, { maxExportMp: 43 })).toBeNull();
  });

  it("the import queue (M77) is shared, as the import route uses it: two sessions' imports run one after the other", async () => {
    const [a, b] = [await createSession(storage, clock), await createSession(storage, clock)];
    const order: string[] = [];
    const run = (id: string) =>
      sharedSlot("import").run(async () => {
        order.push(`start ${id}`);
        await importPhotos(storage, id, drop("1.jpg"), { maxPhotos: 100 });
        order.push(`end ${id}`);
      });
    await Promise.all([run(a.id), run(b.id)]);
    expect(order).toEqual([`start ${a.id}`, `end ${a.id}`, `start ${b.id}`, `end ${b.id}`]);
  });
});
