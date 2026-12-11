/**
 * Expiry during work (spec §6 Hosted mode, M87, M89): an import or export still running when its
 * session's folder is deleted (cleanup or [Delete now]) ends with an error answer, writes nothing
 * back (the folder isn't re-created) and frees its queue slot.
 */
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addToCollage, placeImported } from "@/lib/arrange";
import { exportProject } from "@/lib/export";
import type { ExportEvent } from "@/lib/export/events";
import { exportInTurn } from "@/lib/export/queued";
import { importPhotos, type DroppedFile } from "@/lib/import";
import type { ImportEvent } from "@/lib/import/events";
import { importInTurn } from "@/lib/import/queued";
import { createSlot, type Slot } from "@/lib/queue";
import { createStorage, type Storage } from "@/lib/storage";
import { sweepExpiredSessions } from "./cleanup";
import { createSession, deleteSession } from "./index";

let root: string;
let storage: Storage;
let jpg: Uint8Array;

const HOUR = 60 * 60 * 1000;
const clock = { sessionHours: 4 };
const drop = (...names: string[]): DroppedFile[] => names.map((name) => ({ name, data: jpg }));
const quiet = { log: () => {} };

beforeAll(async () => {
  jpg = await sharp({ create: { width: 40, height: 30, channels: 3, background: { r: 120, g: 160, b: 200 } } }).jpeg().toBuffer();
});

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "collage-expiry-"));
  storage = createStorage(root);
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

/** The import as the import route runs it: import, then place the new photos. */
function importJob(store: Storage, id: string, files: DroppedFile[]) {
  return async () => {
    const before = await store.readPhotos(id);
    const result = await importPhotos(store, id, files, { maxPhotos: 100 });
    if (result.ok && result.imported.length > 0) await placeImported(store, id, before, result.imported, 1);
    return result;
  };
}

/** The slot is free: a job run now starts at once. */
async function expectFree(slot: Slot) {
  expect(slot.busy).toBe(false);
  expect(await slot.run(() => "next")).toBe("next");
}

describe("an import when its session's folder is deleted", () => {
  it("between two photos ([Delete now]): an error answer, no folder re-created, the slot freed", async () => {
    const { id } = await createSession(storage, clock);
    let saves = 0;
    const deleting: Storage = {
      ...storage,
      savePhoto: async (name, photo) => {
        if (++saves === 2) await deleteSession(storage, id);
        return storage.savePhoto(name, photo);
      },
    };
    const slot = createSlot();
    const events: ImportEvent[] = [];
    await importInTurn(slot, importJob(deleting, id, drop("1.jpg", "2.jpg", "3.jpg")), (e) => events.push(e));
    expect(events.at(-1)).toMatchObject({ type: "error" });
    expect(await readdir(root)).toEqual([]);
    await expectFree(slot);
  });

  it("by the cleanup, once the photos are saved and before they're placed: the same", async () => {
    const { id } = await createSession(storage, { ...clock, now: new Date(Date.now() - 4 * HOUR + 1000) });
    const deleting: Storage = {
      ...storage,
      readLayout: async (name) => {
        // The session's hours run out while the photos are written; the sweep comes before they're placed.
        await sweepExpiredSessions(storage, { ...clock, now: new Date(Date.now() + HOUR) }, quiet);
        return storage.readLayout(name);
      },
    };
    const slot = createSlot();
    const events: ImportEvent[] = [];
    await importInTurn(slot, importJob(deleting, id, drop("1.jpg")), (e) => events.push(e));
    expect(events.at(-1)).toMatchObject({ type: "error" });
    expect(await readdir(root)).toEqual([]);
    await expectFree(slot);
  });

  it("while it waits its turn: an error answer when its turn comes, nothing written", async () => {
    const { id } = await createSession(storage, clock);
    const slot = createSlot();
    let release!: () => void;
    const before = slot.run(() => new Promise<void>((resolve) => (release = resolve)));
    const events: ImportEvent[] = [];
    const waiting = importInTurn(slot, importJob(storage, id, drop("1.jpg")), (e) => events.push(e));
    await deleteSession(storage, id);
    release();
    await Promise.all([before, waiting]);
    expect(events.map((e) => e.type)).toEqual(["waiting", "started", "error"]);
    expect(await readdir(root)).toEqual([]);
    await expectFree(slot);
  });
});

describe("an export when its session's folder is deleted", () => {
  async function arrangedSession() {
    const { id } = await createSession(storage, clock);
    await importPhotos(storage, id, drop("1.jpg", "2.jpg"), { maxPhotos: 100 });
    await addToCollage(storage, id, ["1.jpg", "2.jpg"], 1);
    return id;
  }

  it("while it's drawn: an error answer, no folder re-created, the slot freed", async () => {
    const id = await arrangedSession();
    let reads = 0;
    const deleting: Storage = {
      ...storage,
      readSource: async (name, photo) => {
        const bytes = await storage.readSource(name, photo);
        // Both originals are read; the session is deleted before the file is saved.
        if (++reads === 2) await deleteSession(storage, id);
        return bytes;
      },
    };
    const slot = createSlot();
    const events: ExportEvent[] = [];
    await exportInTurn(slot, () => exportProject(deleting, id, new Date(), { latestOnly: true }), (e) => events.push(e));
    expect(events).toEqual([{ type: "started" }, { type: "error", reason: "failed" }]);
    expect(await readdir(root)).toEqual([]);
    await expectFree(slot);
  });

  it("while it waits its turn: an error answer when its turn comes", async () => {
    const id = await arrangedSession();
    const slot = createSlot();
    let release!: () => void;
    const before = slot.run(() => new Promise<void>((resolve) => (release = resolve)));
    const events: ExportEvent[] = [];
    const waiting = exportInTurn(slot, () => exportProject(storage, id), (e) => events.push(e));
    await deleteSession(storage, id);
    release();
    await Promise.all([before, waiting]);
    expect(events).toEqual([{ type: "waiting" }, { type: "started" }, { type: "error", reason: "failed" }]);
    expect(await readdir(root)).toEqual([]);
    await expectFree(slot);
  });
});

describe("storage never re-creates a deleted project's folder", () => {
  it("saving a photo or an export into it is not-found", async () => {
    const { id } = await createSession(storage, clock);
    await deleteSession(storage, id);
    await expect(storage.savePhoto(id, { name: "1.jpg", source: jpg, thumbnail: jpg, width: 40, height: 30 })).rejects.toMatchObject({ kind: "not-found" });
    await expect(storage.saveExport(id, "exported.jpg", jpg)).rejects.toMatchObject({ kind: "not-found" });
    await expect(storage.writeLayout(id, null)).rejects.toMatchObject({ kind: "not-found" });
    expect(await readdir(root)).toEqual([]);
  });
});
