import { describe, expect, it, vi } from "vitest";
import { ExportDiskFull, ExportProjectFull } from "@/lib/export/request";
import type { ImportResult } from "@/lib/import";
import type { PickedFile } from "@/lib/import/drop";
import { DropTooBig } from "@/lib/import/upload";
import type { Layout } from "@/lib/layout";
import type { Settings } from "@/lib/storage";
import { createProjectStore, takeHandoff, type Rearrange, type SaveSettings, type Upload } from "./project-store";

const picked = (path: string): PickedFile => ({ file: new File(["x"], path.split("/").pop()!), path });
const files: PickedFile[] = [picked("a.jpg")];

/** An upload the test finishes by hand, with progress steps in between. */
function controlledUpload() {
  let finish!: (result: ImportResult) => void;
  let fail!: (error: Error) => void;
  let progress!: (done: number, total: number) => void;
  let waiting!: () => void;
  let started!: () => void;
  const upload: Upload = (_project, _files, options) => {
    progress = options!.onProgress!;
    waiting = options!.onWaiting!;
    started = options!.onStarted!;
    return new Promise((resolve, reject) => {
      finish = resolve;
      fail = reject;
    });
  };
  return { upload, finish: (r: ImportResult) => finish(r), fail: (e: Error) => fail(e), progress: (d: number, t: number) => progress(d, t), waiting: () => waiting(), started: () => started() };
}

describe("project store: import", () => {
  it("shows waiting for another import, then the usual progress once it starts (M77)", async () => {
    const control = controlledUpload();
    const store = createProjectStore("P", { upload: control.upload });
    const running = store.getState().importFiles(files);
    control.waiting();
    expect(store.getState().importing).toEqual({ done: 0, total: null, waiting: true });
    control.started();
    expect(store.getState().importing).toEqual({ done: 0, total: null });
    control.progress(1, 1);
    expect(store.getState().importing).toEqual({ done: 1, total: 1 });
    control.finish({ ok: true, imported: ["a.jpg"], duplicates: [], skipped: 0 });
    await running;
    expect(store.getState().importing).toBeNull();
  });

  it("follows the progress, then keeps the answer and shows Saved (M22, M46)", async () => {
    const control = controlledUpload();
    const store = createProjectStore("P", { upload: control.upload });
    expect(store.getState().save).toBe("idle");

    const running = store.getState().importFiles(files);
    expect(store.getState().importing).toEqual({ done: 0, total: null });
    expect(store.getState().save).toBe("saving");
    control.progress(3, 40);
    expect(store.getState().importing).toEqual({ done: 3, total: 40 });

    const result: ImportResult = { ok: true, imported: ["a.jpg"], duplicates: [], skipped: 3 };
    control.finish(result);
    expect(await running).toEqual(result);
    expect(store.getState()).toMatchObject({ importing: null, lastImport: result, importFailed: false, save: "saved" });
  });

  it("a refused drop stores nothing: the save status goes back (M24)", async () => {
    const control = controlledUpload();
    const store = createProjectStore("P", { upload: control.upload });
    const running = store.getState().importFiles(files);
    control.finish({ ok: false, reason: "limit", limit: 5, fit: 0, photos: 10, skipped: 0 });
    await running;
    expect(store.getState()).toMatchObject({ importing: null, save: "idle", lastImport: { reason: "limit" } });
  });

  it("a failed import is flagged and clears the last answer", async () => {
    const control = controlledUpload();
    const store = createProjectStore("P", { upload: control.upload });
    const running = store.getState().importFiles(files);
    control.fail(new Error("network"));
    expect(await running).toBeNull();
    expect(store.getState()).toMatchObject({ importing: null, importFailed: true, lastImport: null, save: "idle" });
  });

  it("a drop the server refuses as too big is flagged apart, and clears on the next drop (M71)", async () => {
    const control = controlledUpload();
    const store = createProjectStore("P", { upload: control.upload });
    const running = store.getState().importFiles(files);
    control.fail(new DropTooBig("413"));
    expect(await running).toBeNull();
    expect(store.getState()).toMatchObject({ importing: null, importFailed: false, dropTooBig: true, save: "idle" });

    const next = store.getState().importFiles(files);
    expect(store.getState().dropTooBig).toBe(false);
    control.finish({ ok: true, imported: [], duplicates: [], skipped: 0 });
    await next;
  });

  it("passes the photo size limit to the upload, so the browser leaves out bigger files (M71)", async () => {
    const limits: (number | undefined)[] = [];
    const upload: Upload = async (_project, _files, options) => {
      limits.push(options?.maxPhotoMb);
      return { ok: true, imported: [], duplicates: [], skipped: 0 };
    };
    await createProjectStore("P", { upload }, { maxPhotoMb: 12 }).getState().importFiles(files);
    expect(limits).toEqual([12]);
  });

  it("marks an import that holds HEIC photos while it runs, for the hosted mode's warning", async () => {
    const control = controlledUpload();
    const store = createProjectStore("P", { upload: control.upload });
    const next = store.getState().importFiles([picked("a.jpg"), picked("IMG_1.HEIC")]);
    expect(store.getState().importHeic).toBe(true);
    control.finish({ ok: true, imported: [], duplicates: [], skipped: 0 });
    await next;
    expect(store.getState().importHeic).toBe(false);

    const plain = store.getState().importFiles(files);
    expect(store.getState().importHeic).toBe(false);
    control.finish({ ok: true, imported: [], duplicates: [], skipped: 0 });
    await plain;
  });

  it("ignores a drop while another import runs, and an empty drop", async () => {
    const control = controlledUpload();
    const store = createProjectStore("P", { upload: control.upload });
    expect(await store.getState().importFiles([])).toBeNull();
    expect(store.getState().importing).toBeNull();
    void store.getState().importFiles(files);
    expect(await store.getState().importFiles(files)).toBeNull();
  });
});

describe("project store: duplicates (M23)", () => {
  /** An upload that answers each call from `answers`, in order, and records what was sent. */
  function scriptedUpload(answers: ImportResult[]) {
    const calls: { files: string[]; overwrite: readonly string[] | undefined }[] = [];
    const upload: Upload = async (_project, sent, options) => {
      calls.push({ files: sent.map((f) => f.path), overwrite: options?.overwrite });
      return answers[calls.length - 1];
    };
    return { upload, calls };
  }

  const drop = [picked("trip/IMG_1.heic"), picked("trip/b.jpg"), picked("trip/c.jpg"), picked("x/B.JPG")];
  const firstAnswer: ImportResult = {
    ok: true,
    imported: ["c.jpg", "B-2.JPG"],
    duplicates: [
      { file: "trip/IMG_1.heic", name: "IMG_1.jpg" },
      { file: "trip/b.jpg", name: "b.jpg" },
    ],
    skipped: 1,
  };

  it("asks about each duplicate in turn, then sends the ones to overwrite again in one request", async () => {
    const { upload, calls } = scriptedUpload([
      firstAnswer,
      { ok: true, imported: ["IMG_1.jpg"], duplicates: [], skipped: 0 },
    ]);
    const store = createProjectStore("P", { upload });
    await store.getState().importFiles(drop);
    expect(store.getState().duplicates.map((d) => d.name)).toEqual(["IMG_1.jpg", "b.jpg"]);

    expect(await store.getState().answerDuplicate("overwrite")).toBeNull();
    expect(store.getState().duplicates.map((d) => d.name)).toEqual(["b.jpg"]);
    expect(calls).toHaveLength(1);

    const second = await store.getState().answerDuplicate("ignore");
    expect(calls[1]).toEqual({ files: ["trip/IMG_1.heic"], overwrite: ["IMG_1.jpg"] });
    expect(second).toMatchObject({ ok: true, imported: ["IMG_1.jpg"] });
    // The messages of the first drop stay; the photos of both requests count as imported.
    expect(store.getState()).toMatchObject({
      duplicates: [],
      importing: null,
      save: "saved",
      lastImport: { ok: true, imported: ["c.jpg", "B-2.JPG", "IMG_1.jpg"], duplicates: [], skipped: 1 },
    });
    // An overwritten photo gets a new thumbnail version, so the grid loads the new thumbnail.
    expect(store.getState().thumbnailVersions).toEqual({ "IMG_1.jpg": 1 });
  });

  it("keeps the files-too-big and too-many-pixels messages of the first drop after overwriting (M18b, M70)", async () => {
    const { upload } = scriptedUpload([
      { ...firstAnswer, tooBig: { files: 2, limitMb: 10 }, tooManyPixels: { files: 1, limitMp: 100 } },
      { ok: true, imported: ["IMG_1.jpg"], duplicates: [], skipped: 0 },
    ]);
    const store = createProjectStore("P", { upload });
    await store.getState().importFiles(drop);
    await store.getState().answerDuplicate("overwrite");
    await store.getState().answerDuplicate("ignore");
    expect(store.getState().lastImport).toMatchObject({
      skipped: 1,
      tooBig: { files: 2, limitMb: 10 },
      tooManyPixels: { files: 1, limitMp: 100 },
    });
  });

  it("an overwrite refused for too little disk space shows that message (M75)", async () => {
    const { upload } = scriptedUpload([firstAnswer, { ok: false, reason: "disk-full", skipped: 0 }]);
    const store = createProjectStore("P", { upload });
    await store.getState().importFiles(drop);
    await store.getState().answerDuplicate("overwrite");
    await store.getState().answerDuplicate("ignore");
    expect(store.getState().lastImport).toMatchObject({ ok: false, reason: "disk-full" });
    expect(store.getState().thumbnailVersions).toEqual({});
  });

  it("ignoring every duplicate sends nothing more", async () => {
    const { upload, calls } = scriptedUpload([firstAnswer]);
    const store = createProjectStore("P", { upload });
    await store.getState().importFiles(drop);
    await store.getState().answerDuplicate("ignore");
    expect(await store.getState().answerDuplicate("ignore")).toBeNull();
    expect(calls).toHaveLength(1);
    expect(store.getState()).toMatchObject({ duplicates: [], thumbnailVersions: {}, save: "saved" });
  });

  it("matches a duplicate to its file ignoring case", async () => {
    const { upload, calls } = scriptedUpload([
      { ok: true, imported: [], duplicates: [{ file: "img_1.JPG", name: "IMG_1.jpg" }], skipped: 0 },
      { ok: true, imported: ["IMG_1.jpg"], duplicates: [], skipped: 0 },
    ]);
    const store = createProjectStore("P", { upload });
    await store.getState().importFiles([picked("img_1.JPG")]);
    await store.getState().answerDuplicate("overwrite");
    expect(calls[1]).toEqual({ files: ["img_1.JPG"], overwrite: ["IMG_1.jpg"] });
  });

  it("takes no new drop while a duplicate question is open", async () => {
    const { upload, calls } = scriptedUpload([firstAnswer]);
    const store = createProjectStore("P", { upload });
    await store.getState().importFiles(drop);
    expect(await store.getState().importFiles(files)).toBeNull();
    expect(calls).toHaveLength(1);
  });
});

describe("project store: arrange (M29, M31, M46)", () => {
  const imported = (names: string[]): Upload => async () => ({ ok: true, imported: names, duplicates: [], skipped: 0 });

  it("an import that stores photos offers to arrange them; Later clears the offer", async () => {
    const store = createProjectStore("P", { upload: imported(["a.jpg", "b.jpg"]) });
    expect(store.getState().arrangeOffer).toBeNull();
    await store.getState().importFiles(files);
    expect(store.getState().arrangeOffer).toEqual(["a.jpg", "b.jpg"]);
    store.getState().dismissArrangeOffer();
    expect(store.getState().arrangeOffer).toBeNull();
  });

  it("no offer when nothing was stored (refused drop, only duplicates)", async () => {
    const refused = createProjectStore("P", {
      upload: async () => ({ ok: false, reason: "limit", limit: 5, fit: 0, photos: 10, skipped: 0 }),
    });
    await refused.getState().importFiles(files);
    expect(refused.getState().arrangeOffer).toBeNull();

    const none = createProjectStore("P", { upload: imported([]) });
    await none.getState().importFiles(files);
    expect(none.getState().arrangeOffer).toBeNull();
  });

  it("overwritten photos join the offer", async () => {
    const answers: ImportResult[] = [
      { ok: true, imported: ["c.jpg"], duplicates: [{ file: "a.jpg", name: "a.jpg" }], skipped: 0 },
      { ok: true, imported: ["a.jpg"], duplicates: [], skipped: 0 },
    ];
    let call = 0;
    const store = createProjectStore("P", { upload: async () => answers[call++] });
    await store.getState().importFiles([picked("a.jpg"), picked("c.jpg")]);
    await store.getState().answerDuplicate("overwrite");
    expect(store.getState().arrangeOffer).toEqual(["c.jpg", "a.jpg"]);
  });

  it("rearrange: Saving… while it runs, then Saved; the offer is cleared", async () => {
    let finish!: (ok: boolean) => void;
    const calls: string[] = [];
    const store = createProjectStore("P", {
      upload: imported(["a.jpg"]),
      rearrange: (project) => {
        calls.push(project);
        return new Promise((resolve) => (finish = (ok) => resolve(ok ? { previous: null } : null)));
      },
    });
    await store.getState().importFiles(files);
    const running = store.getState().rearrange();
    expect(store.getState()).toMatchObject({ rearranging: true, save: "saving", arrangeOffer: null });
    // A second click while it runs does nothing.
    expect(await store.getState().rearrange()).toBe(false);
    finish(true);
    expect(await running).toBe(true);
    expect(calls).toEqual(["P"]);
    expect(store.getState()).toMatchObject({ rearranging: false, save: "saved" });
  });

  it("a failed rearrange puts the save status back", async () => {
    const store = createProjectStore("P", { rearrange: async () => Promise.reject(new Error("boom")) });
    expect(await store.getState().rearrange()).toBe(false);
    expect(store.getState()).toMatchObject({ rearranging: false, save: "idle", rearrangeFailed: true });
  });

  it("nothing to arrange (no photos): the save status stays", async () => {
    const store = createProjectStore("P", { rearrange: async () => null });
    expect(await store.getState().rearrange()).toBe(false);
    expect(store.getState()).toMatchObject({ rearranging: false, save: "idle", rearrangeFailed: false });
  });
});

describe("project store: undo rearrange (M45)", () => {
  const layout = (n: number): Layout => ({
    system: "slicing",
    frames: { "a.jpg": { x: 0, y: 0, w: n / 10, h: 1, cropX: 0.5, cropY: 0.5 } },
    data: n,
  });

  /** Each Rearrange replaces the saved layout with the next one, starting from `start`. */
  function server(start: Layout | null) {
    let saved = start;
    let n = 1;
    const restored: Layout[] = [];
    const rearrange: Rearrange = async () => {
      const previous = saved;
      saved = layout(++n);
      return { previous };
    };
    const undo = async (_project: string, l: Layout) => {
      restored.push(l);
      saved = l;
      return true;
    };
    return { rearrange, undo, restored, saved: () => saved };
  }

  it("nothing to undo before a Rearrange", async () => {
    const store = createProjectStore("P");
    expect(store.getState().canUndoRearrange).toBe(false);
    expect(await store.getState().undoRearrange()).toBe(false);
  });

  it("undo after Rearrange saves the layout from before it back, once (no redo)", async () => {
    const s = server(layout(1));
    const store = createProjectStore("P", { rearrange: s.rearrange, undo: s.undo });
    await store.getState().rearrange();
    await store.getState().rearrange();
    expect(store.getState().canUndoRearrange).toBe(true);

    const undoing = store.getState().undoRearrange();
    expect(store.getState().save).toBe("saving");
    expect(await undoing).toBe(true);
    expect(s.restored).toEqual([layout(2)]);
    expect(s.saved()).toEqual(layout(2));
    expect(store.getState()).toMatchObject({ canUndoRearrange: false, save: "saved" });
    // One step only.
    expect(await store.getState().undoRearrange()).toBe(false);
    expect(s.restored).toHaveLength(1);
  });

  it("the first Rearrange (no layout before it) has nothing to undo", async () => {
    const s = server(null);
    const store = createProjectStore("P", { rearrange: s.rearrange, undo: s.undo });
    await store.getState().rearrange();
    expect(store.getState().canUndoRearrange).toBe(false);
  });

  it("an import that stores photos clears it", async () => {
    const s = server(layout(1));
    const upload: Upload = async () => ({ ok: true, imported: ["b.jpg"], duplicates: [], skipped: 0 });
    const store = createProjectStore("P", { rearrange: s.rearrange, undo: s.undo, upload });
    await store.getState().rearrange();
    await store.getState().importFiles(files);
    expect(store.getState().canUndoRearrange).toBe(false);
    expect(await store.getState().undoRearrange()).toBe(false);
    expect(s.restored).toHaveLength(0);
  });

  it("an import that stores nothing keeps it", async () => {
    const s = server(layout(1));
    const upload: Upload = async () => ({ ok: true, imported: [], duplicates: [], skipped: 2 });
    const store = createProjectStore("P", { rearrange: s.rearrange, undo: s.undo, upload });
    await store.getState().rearrange();
    await store.getState().importFiles(files);
    expect(store.getState().canUndoRearrange).toBe(true);
  });

  it("any other change clears it (clearUndo, for swap, crop, removal, settings)", async () => {
    const s = server(layout(1));
    const store = createProjectStore("P", { rearrange: s.rearrange, undo: s.undo });
    await store.getState().rearrange();
    store.getState().clearUndo();
    expect(store.getState().canUndoRearrange).toBe(false);
  });

  it("a new store (project closed or reloaded) has nothing to undo", async () => {
    const s = server(layout(1));
    const first = createProjectStore("P", { rearrange: s.rearrange, undo: s.undo });
    await first.getState().rearrange();
    expect(createProjectStore("P").getState().canUndoRearrange).toBe(false);
  });

  it("refused by the server (photos changed): cleared, the save status stays", async () => {
    const s = server(layout(1));
    const store = createProjectStore("P", { rearrange: s.rearrange, undo: async () => false });
    await store.getState().rearrange();
    expect(await store.getState().undoRearrange()).toBe(false);
    expect(store.getState()).toMatchObject({ canUndoRearrange: false, save: "saved", undoFailed: false });
  });

  it("a failed undo keeps it, so it can be tried again", async () => {
    const s = server(layout(1));
    const store = createProjectStore("P", { rearrange: s.rearrange, undo: async () => Promise.reject(new Error("x")) });
    await store.getState().rearrange();
    expect(await store.getState().undoRearrange()).toBe(false);
    expect(store.getState()).toMatchObject({ canUndoRearrange: true, save: "saved", undoFailed: true });
  });

  it("no undo while a Rearrange runs", async () => {
    const s = server(layout(1));
    let calls = 0;
    const store = createProjectStore("P", {
      rearrange: async (p) => (++calls === 2 ? new Promise(() => {}) : s.rearrange(p)),
      undo: s.undo,
    });
    await store.getState().rearrange();
    void store.getState().rearrange();
    expect(await store.getState().undoRearrange()).toBe(false);
  });
});

describe("project store: undo rearrange, one request at a time", () => {
  it("a second undo while the first runs sends nothing", async () => {
    let finish!: (ok: boolean) => void;
    let sent = 0;
    const store = createProjectStore("P", {
      rearrange: async () => ({ previous: { system: "slicing", frames: {}, data: null } }),
      undo: () => {
        sent++;
        return new Promise((resolve) => (finish = resolve));
      },
    });
    await store.getState().rearrange();
    const first = store.getState().undoRearrange();
    expect(store.getState().canUndoRearrange).toBe(false);
    expect(await store.getState().undoRearrange()).toBe(false);
    finish(true);
    expect(await first).toBe(true);
    expect(sent).toBe(1);
  });
});

describe("project store: hover and remove a photo (M27, M28)", () => {
  it("keeps the hovered photo, for the frame highlight", () => {
    const store = createProjectStore("P");
    expect(store.getState().hovered).toBeNull();
    store.getState().hover("a.jpg");
    expect(store.getState().hovered).toBe("a.jpg");
    store.getState().hover(null);
    expect(store.getState().hovered).toBeNull();
  });

  it("asks first: remove only runs after confirm, and the question closes", async () => {
    const removed: string[] = [];
    const store = createProjectStore("P", { remove: async (_p, photo) => void removed.push(photo) });
    store.getState().askRemove("a.jpg");
    expect(store.getState().toRemove).toBe("a.jpg");
    expect(removed).toEqual([]);
    store.getState().cancelRemove();
    expect(store.getState().toRemove).toBeNull();
    expect(await store.getState().confirmRemove()).toBe(false);
    expect(removed).toEqual([]);
  });

  it("confirm: Saving… then Saved, the photo is removed, undo rearrange ends (M45, M46)", async () => {
    let finish!: () => void;
    const removed: string[] = [];
    const store = createProjectStore("P", {
      rearrange: async () => ({ previous: { system: "slicing", frames: {}, data: null } }),
      remove: (project, photo) => {
        removed.push(`${project}/${photo}`);
        return new Promise<void>((resolve) => (finish = resolve));
      },
    });
    await store.getState().rearrange();
    store.getState().hover("a.jpg");
    store.getState().askRemove("a.jpg");
    const running = store.getState().confirmRemove();
    expect(store.getState()).toMatchObject({ save: "saving", removing: "a.jpg", toRemove: null });
    finish();
    expect(await running).toBe(true);
    expect(removed).toEqual(["P/a.jpg"]);
    expect(store.getState()).toMatchObject({ save: "saved", removing: null, canUndoRearrange: false, hovered: null });
  });

  it("a failed removal is flagged, the save status goes back", async () => {
    const store = createProjectStore("P", { remove: async () => Promise.reject(new Error("x")) });
    store.getState().askRemove("a.jpg");
    expect(await store.getState().confirmRemove()).toBe(false);
    expect(store.getState()).toMatchObject({ save: "idle", removing: null, removeFailed: true });
  });

  it("a removed photo leaves the offer to arrange (M29)", async () => {
    const upload: Upload = async () => ({ ok: true, imported: ["a.jpg", "b.jpg"], duplicates: [], skipped: 0 });
    const store = createProjectStore("P", { upload, remove: async () => {} });
    await store.getState().importFiles(files);
    store.getState().askRemove("a.jpg");
    await store.getState().confirmRemove();
    expect(store.getState().arrangeOffer).toEqual(["b.jpg"]);
  });
});

describe("project store: swap photos (M36)", () => {
  it("Saving… then Saved, frames animate, undo rearrange ends (M45, M46)", async () => {
    let finish!: (saved: boolean) => void;
    const swapped: string[] = [];
    const store = createProjectStore("P", {
      rearrange: async () => ({ previous: { system: "slicing", frames: {}, data: null } }),
      swap: (project, a, b) => {
        swapped.push(`${project}/${a}/${b}`);
        return new Promise<boolean>((resolve) => (finish = resolve));
      },
    });
    await store.getState().rearrange();
    expect(store.getState().animateFrames).toBe(false);
    const running = store.getState().swap("a.jpg", "b.jpg");
    expect(store.getState()).toMatchObject({ save: "saving", swapping: ["a.jpg", "b.jpg"], animateFrames: true });
    finish(true);
    expect(await running).toBe(true);
    expect(swapped).toEqual(["P/a.jpg/b.jpg"]);
    expect(store.getState()).toMatchObject({ save: "saved", swapping: null, canUndoRearrange: false, undoLayout: null });
  });

  it("a photo dropped on itself: nothing sent", async () => {
    let sent = 0;
    const store = createProjectStore("P", { swap: async () => (sent++, true) });
    expect(await store.getState().swap("a.jpg", "a.jpg")).toBe(false);
    expect(sent).toBe(0);
    expect(store.getState().save).toBe("idle");
  });

  it("one swap at a time; none while a Rearrange runs", async () => {
    let finish!: (saved: boolean) => void;
    let sent = 0;
    const store = createProjectStore("P", {
      swap: () => (sent++, new Promise<boolean>((resolve) => (finish = resolve))),
      rearrange: () => new Promise(() => {}),
    });
    const first = store.getState().swap("a.jpg", "b.jpg");
    expect(await store.getState().swap("b.jpg", "c.jpg")).toBe(false);
    finish(true);
    await first;
    void store.getState().rearrange();
    expect(await store.getState().swap("a.jpg", "b.jpg")).toBe(false);
    expect(sent).toBe(1);
  });

  it("nothing swapped on the server: the save status and the undo stay", async () => {
    const store = createProjectStore("P", {
      rearrange: async () => ({ previous: { system: "slicing", frames: {}, data: null } }),
      swap: async () => false,
    });
    await store.getState().rearrange();
    expect(await store.getState().swap("a.jpg", "b.jpg")).toBe(false);
    expect(store.getState()).toMatchObject({ save: "saved", swapping: null, canUndoRearrange: true });
  });

  it("a failed swap is flagged, the save status goes back", async () => {
    const store = createProjectStore("P", { swap: async () => Promise.reject(new Error("x")) });
    expect(await store.getState().swap("a.jpg", "b.jpg")).toBe(false);
    expect(store.getState()).toMatchObject({ save: "idle", swapping: null, swapFailed: true });
  });

  it("frames stop animating once another change redraws the collage (Rearrange)", async () => {
    const store = createProjectStore("P", {
      swap: async () => true,
      rearrange: async () => ({ previous: null }),
    });
    await store.getState().swap("a.jpg", "b.jpg");
    expect(store.getState().animateFrames).toBe(true);
    await store.getState().rearrange();
    expect(store.getState().animateFrames).toBe(false);
  });
});

describe("project store: crop mode (M40, M41)", () => {
  const image = { left: -0.25, top: 0, width: 1.5, height: 1 };
  const moved = { ...image, left: -0.5 };
  /** Saves wait in a queue: lets the queued one start. */
  const tick = () => new Promise((resolve) => setTimeout(resolve));

  it("double-click enters crop mode; a drag moves the photo; its crop is saved: Saving… then Saved, undo ends (M45, M46)", async () => {
    let finish!: (saved: boolean) => void;
    const sent: string[] = [];
    const store = createProjectStore("P", {
      rearrange: async () => ({ previous: { system: "slicing", frames: {}, data: null } }),
      crop: (project, photo, cropX, cropY) => {
        sent.push(`${project}/${photo}/${cropX}/${cropY}`);
        return new Promise<boolean>((resolve) => (finish = resolve));
      },
    });
    await store.getState().rearrange();
    expect(store.getState().startCrop("a.jpg", image)).toBe(true);
    expect(store.getState().cropping).toEqual({ photo: "a.jpg", image, active: true });
    store.getState().moveCrop(moved);
    expect(store.getState().cropping).toEqual({ photo: "a.jpg", image: moved, active: true });

    const saving = store.getState().saveCrop();
    expect(store.getState().save).toBe("saving");
    await tick();
    finish(true);
    expect(await saving).toBe(true);
    expect(sent).toEqual(["P/a.jpg/1/0.5"]);
    expect(store.getState()).toMatchObject({ save: "saved", canUndoRearrange: false, undoLayout: null });
    expect(store.getState().cropping?.active).toBe(true);
  });

  it("Enter or a click outside ends crop mode", () => {
    const store = createProjectStore("P", { crop: async () => true });
    store.getState().startCrop("a.jpg", image);
    store.getState().endCrop();
    expect(store.getState().cropping).toBeNull();
  });

  it("ended while the crop is still saving: the moved photo stays shown until it's saved", async () => {
    let finish!: (saved: boolean) => void;
    const store = createProjectStore("P", { crop: () => new Promise<boolean>((resolve) => (finish = resolve)) });
    store.getState().startCrop("a.jpg", image);
    store.getState().moveCrop(moved);
    const saving = store.getState().saveCrop();
    store.getState().endCrop();
    expect(store.getState().cropping).toEqual({ photo: "a.jpg", image: moved, active: false });
    store.getState().moveCrop(image);
    expect(store.getState().cropping?.image).toBe(moved);
    await tick();
    finish(true);
    await saving;
    expect(store.getState().cropping).toBeNull();
  });

  it("saves are sent one after another, in order", async () => {
    const finishes: ((saved: boolean) => void)[] = [];
    const sent: number[] = [];
    const store = createProjectStore("P", {
      crop: (_p, _photo, cropX) => (sent.push(cropX), new Promise<boolean>((resolve) => finishes.push(resolve))),
    });
    store.getState().startCrop("a.jpg", image);
    store.getState().moveCrop(moved);
    const first = store.getState().saveCrop();
    store.getState().moveCrop({ ...image, left: 0 });
    const second = store.getState().saveCrop();
    await tick();
    expect(sent).toEqual([1]);
    finishes[0](true);
    await first;
    await tick();
    expect(sent).toEqual([1, 0]);
    finishes[1](true);
    expect(await second).toBe(true);
  });

  it("no crop mode while a swap, Rearrange or import runs", () => {
    const store = createProjectStore("P", { swap: () => new Promise(() => {}) });
    void store.getState().swap("a.jpg", "b.jpg");
    expect(store.getState().startCrop("a.jpg", image)).toBe(false);
    expect(store.getState().cropping).toBeNull();
  });

  it("nothing in crop mode: nothing saved", async () => {
    let sent = 0;
    const store = createProjectStore("P", { crop: async () => (sent++, true) });
    expect(await store.getState().saveCrop()).toBe(false);
    expect(sent).toBe(0);
  });

  it("a failed save is flagged, the save status goes back", async () => {
    const store = createProjectStore("P", { crop: async () => Promise.reject(new Error("x")) });
    store.getState().startCrop("a.jpg", image);
    expect(await store.getState().saveCrop()).toBe(false);
    expect(store.getState()).toMatchObject({ save: "idle", cropFailed: true });
  });
});

describe("project store: settings (M13, M14, M14b, M45, M46)", () => {
  const settings: Settings = {
    name: "P",
    width: 64,
    height: 48,
    unit: "cm",
    dpi: 300,
    layoutSystem: "pinwheel",
    order: "filename",
  };
  const withUndo = async (save: SaveSettings) => {
    const store = createProjectStore("P", {
      settings: save,
      rearrange: async () => ({ previous: { system: "slicing", frames: {}, data: null } }),
    });
    await store.getState().rearrange();
    expect(store.getState().canUndoRearrange).toBe(true);
    return store;
  };

  it("a saved change shows Saved and ends the undo rearrange", async () => {
    const calls: unknown[] = [];
    const store = await withUndo(async (...args) => (calls.push(args), { status: "saved", name: "P", rearranged: false }));
    const saving = store.getState().saveSettings({ ...settings, dpi: 150 });
    expect(store.getState().save).toBe("saving");
    expect(await saving).toEqual({ status: "saved", name: "P" });
    expect(calls).toEqual([["P", { ...settings, dpi: 150 }, { rearrange: false }]]);
    expect(store.getState()).toMatchObject({ save: "saved", canUndoRearrange: false, undoLayout: null });
  });

  it("a broken name rule: the rule, nothing saved, undo kept", async () => {
    const store = await withUndo(async () => ({ status: "bad-name", rule: "unique" }));
    expect(await store.getState().saveSettings({ ...settings, name: "Other" })).toEqual({ status: "bad-name", rule: "unique" });
    expect(store.getState()).toMatchObject({ save: "saved", canUndoRearrange: true });
  });

  it("a ratio change asks; Cancel: nothing saved, the change is cancelled", async () => {
    const calls: unknown[] = [];
    const store = createProjectStore("P", { settings: async (...args) => (calls.push(args), { status: "ratio" }) });
    const saving = store.getState().saveSettings({ ...settings, width: 50, height: 50 });
    await new Promise((resolve) => setTimeout(resolve));
    expect(store.getState().settingsQuestion).toEqual({ kind: "ratio" });
    store.getState().answerSettingsQuestion("cancel");
    expect(await saving).toEqual({ status: "cancelled" });
    expect(calls).toHaveLength(1);
    expect(store.getState()).toMatchObject({ settingsQuestion: null, save: "idle" });
  });

  it("a ratio change asks; Rearrange: sent again with rearrange, saved, not undoable", async () => {
    const calls: unknown[] = [];
    const store = await withUndo(async (...args) => {
      calls.push(args);
      return args[2]?.rearrange ? { status: "saved", name: "P", rearranged: true } : { status: "ratio" };
    });
    const saving = store.getState().saveSettings({ ...settings, width: 50, height: 50 });
    await new Promise((resolve) => setTimeout(resolve));
    store.getState().answerSettingsQuestion("rearrange");
    expect(store.getState()).toMatchObject({ settingsQuestion: null, rearranging: true, save: "saving" });
    expect(await saving).toEqual({ status: "saved", name: "P" });
    expect(calls.map((c) => (c as unknown[])[2])).toEqual([{ rearrange: false }, { rearrange: true }]);
    expect(store.getState()).toMatchObject({ rearranging: false, save: "saved", canUndoRearrange: false });
  });

  it("Settings starts closed, or open when asked (hosted mode)", () => {
    expect(createProjectStore("P").getState().settingsOpen).toBe(false);
    expect(createProjectStore("P", {}, { settingsOpen: true }).getState().settingsOpen).toBe(true);
  });

  it("a rename: the store works on the new name, and hands Saved and the open Settings to the new page", async () => {
    const calls: string[] = [];
    const store = createProjectStore("P", {
      settings: async (project, s) => (calls.push(project), { status: "saved", name: s.name, rearranged: false }),
    });
    store.getState().setSettingsOpen(true);
    expect(await store.getState().saveSettings({ ...settings, name: "Q" })).toEqual({ status: "saved", name: "Q" });
    expect(store.getState().project).toBe("Q");
    await store.getState().saveSettings({ ...settings, name: "Q", dpi: 72 });
    expect(calls).toEqual(["P", "Q"]);
    expect(takeHandoff("Q")).toEqual({ save: "saved", settingsOpen: true });
    expect(createProjectStore("Q").getState()).toMatchObject({ save: "saved", settingsOpen: true });
  });

  it("a failed save is flagged, the save status goes back", async () => {
    const store = createProjectStore("P", { settings: async () => Promise.reject(new Error("x")) });
    expect(await store.getState().saveSettings(settings)).toEqual({ status: "failed" });
    expect(store.getState()).toMatchObject({ save: "idle", settingsFailed: true });
  });
});

describe("project store: export (M50, M51)", () => {
  it("exporting while it runs, then the file name; nothing about the save status changes", async () => {
    let finish!: (file: string) => void;
    const sent: string[] = [];
    const store = createProjectStore("P", {
      exportCollage: (project) => (sent.push(project), new Promise<string>((resolve) => (finish = resolve))),
    });
    expect(store.getState()).toMatchObject({ exporting: false, exported: null, exportFailed: false });
    const running = store.getState().exportCollage();
    expect(store.getState()).toMatchObject({ exporting: true, exported: null });
    expect(await store.getState().exportCollage()).toBeNull();
    finish("exported_2026-12-10_14-32.jpg");
    expect(await running).toBe("exported_2026-12-10_14-32.jpg");
    expect(sent).toEqual(["P"]);
    expect(store.getState()).toMatchObject({ exporting: false, exported: "exported_2026-12-10_14-32.jpg", save: "idle" });
  });

  it("a new export hides the last message until it is done; a failed one is flagged", async () => {
    let fail!: (error: Error) => void;
    let calls = 0;
    const store = createProjectStore("P", {
      exportCollage: () =>
        ++calls === 1 ? Promise.resolve("a.jpg") : new Promise<string>((_resolve, reject) => (fail = reject)),
    });
    await store.getState().exportCollage();
    const running = store.getState().exportCollage();
    expect(store.getState()).toMatchObject({ exporting: true, exported: null });
    fail(new Error("network"));
    expect(await running).toBeNull();
    expect(store.getState()).toMatchObject({ exporting: false, exported: null, exportFailed: true });
  });

  it("too little disk space is flagged apart from a failed export, and cleared by the next one (M75)", async () => {
    let calls = 0;
    const store = createProjectStore("P", {
      exportCollage: async () => {
        if (++calls === 1) throw new ExportDiskFull("Not enough disk space");
        return "a.jpg";
      },
    });
    expect(store.getState().exportDiskFull).toBe(false);
    expect(await store.getState().exportCollage()).toBeNull();
    expect(store.getState()).toMatchObject({ exporting: false, exportFailed: false, exportDiskFull: true });
    await store.getState().exportCollage();
    expect(store.getState()).toMatchObject({ exportFailed: false, exportDiskFull: false, exported: "a.jpg" });
  });

  it("a full project is flagged apart from a failed export, and cleared by the next one (M76)", async () => {
    let calls = 0;
    const store = createProjectStore("P", {
      exportCollage: async () => {
        if (++calls === 1) throw new ExportProjectFull("The project is full");
        return "a.jpg";
      },
    });
    expect(store.getState().exportProjectFull).toBe(false);
    expect(await store.getState().exportCollage()).toBeNull();
    expect(store.getState()).toMatchObject({ exporting: false, exportFailed: false, exportDiskFull: false, exportProjectFull: true });
    await store.getState().exportCollage();
    expect(store.getState()).toMatchObject({ exportFailed: false, exportProjectFull: false, exported: "a.jpg" });
  });

  it("waiting for another export, then exporting as usual (M72)", async () => {
    let finish!: (file: string) => void;
    let calls!: { onWaiting: () => void; onStarted: () => void };
    const store = createProjectStore("P", {
      exportCollage: (_project, on) => ((calls = on), new Promise<string>((resolve) => (finish = resolve))),
    });
    expect(store.getState().exportWaiting).toBe(false);
    const running = store.getState().exportCollage();
    expect(store.getState()).toMatchObject({ exporting: true, exportWaiting: false });
    calls.onWaiting();
    expect(store.getState()).toMatchObject({ exporting: true, exportWaiting: true });
    calls.onStarted();
    expect(store.getState()).toMatchObject({ exporting: true, exportWaiting: false });
    calls.onWaiting();
    finish("a.jpg");
    await running;
    expect(store.getState()).toMatchObject({ exporting: false, exportWaiting: false, exported: "a.jpg" });
  });

  it("waits for a change still being saved: no export while Saving…", async () => {
    let sent = 0;
    const store = createProjectStore("P", {
      swap: () => new Promise<boolean>(() => {}),
      exportCollage: async () => (sent++, "a.jpg"),
    });
    void store.getState().swap("a.jpg", "b.jpg");
    expect(await store.getState().exportCollage()).toBeNull();
    expect(sent).toBe(0);
  });
});

describe("project store: library and collage (M29, M30, M38, M45, M62–M65)", () => {
  const imported = (names: string[]): Upload => async () => ({ ok: true, imported: names, duplicates: [], skipped: 0 });
  const undoable = { rearrange: async () => ({ previous: { system: "slicing" as const, frames: {}, data: null } }) };

  it("[Arrange] / [Add] sends the photos of the offer to the collage, clears the offer, shows Saved and ends the undo", async () => {
    const calls: unknown[] = [];
    const store = createProjectStore("P", {
      ...undoable,
      upload: imported(["a.jpg", "b.jpg"]),
      add: async (...args) => (calls.push(args), true),
    });
    await store.getState().rearrange();
    await store.getState().importFiles(files);
    const adding = store.getState().acceptArrangeOffer();
    expect(store.getState()).toMatchObject({ adding: true, save: "saving", arrangeOffer: null });
    expect(await adding).toBe(true);
    expect(calls).toEqual([["P", ["a.jpg", "b.jpg"]]]);
    expect(store.getState()).toMatchObject({ adding: false, save: "saved", canUndoRearrange: false });
  });

  it("[Later]: nothing sent, the photos stay in the library", async () => {
    const calls: unknown[] = [];
    const store = createProjectStore("P", { upload: imported(["a.jpg"]), add: async (...args) => (calls.push(args), true) });
    await store.getState().importFiles(files);
    store.getState().dismissArrangeOffer();
    expect(await store.getState().acceptArrangeOffer()).toBe(false);
    expect(calls).toEqual([]);
  });

  it("adding: nothing added keeps the status; a failure is flagged; one change at a time", async () => {
    const none = createProjectStore("P", { add: async () => false });
    expect(await none.getState().addToCollage(["a.jpg"])).toBe(false);
    expect(none.getState()).toMatchObject({ save: "idle", addFailed: false });
    const failing = createProjectStore("P", { add: async () => Promise.reject(new Error("x")) });
    expect(await failing.getState().addToCollage(["a.jpg"])).toBe(false);
    expect(failing.getState()).toMatchObject({ save: "idle", addFailed: true, adding: false });

    let finish!: (ok: boolean) => void;
    const slow = createProjectStore("P", { add: () => new Promise((resolve) => (finish = resolve)) });
    const running = slow.getState().addToCollage(["a.jpg"]);
    expect(await slow.getState().addToCollage(["b.jpg"])).toBe(false);
    expect(await slow.getState().swap("a.jpg", "b.jpg")).toBe(false);
    finish(true);
    expect(await running).toBe(true);
    expect(await slow.getState().addToCollage([])).toBe(false);
  });

  it("× on a collage photo takes it out at once (no question): Saved, the undo ends", async () => {
    const calls: unknown[] = [];
    const store = createProjectStore("P", { ...undoable, takeOut: async (...args) => (calls.push(args), true) });
    await store.getState().rearrange();
    store.getState().hover("a.jpg");
    const running = store.getState().removeFromCollage("a.jpg");
    expect(store.getState()).toMatchObject({ takingOut: "a.jpg", save: "saving", toRemove: null });
    expect(await running).toBe(true);
    expect(calls).toEqual([["P", "a.jpg"]]);
    expect(store.getState()).toMatchObject({ takingOut: null, save: "saved", canUndoRearrange: false, hovered: null });
  });

  it("taking out a photo not in the collage keeps the status; a failure is flagged", async () => {
    const no = createProjectStore("P", { takeOut: async () => false });
    expect(await no.getState().removeFromCollage("a.jpg")).toBe(false);
    expect(no.getState()).toMatchObject({ save: "idle", takeOutFailed: false });
    const failing = createProjectStore("P", { takeOut: async () => Promise.reject(new Error("x")) });
    expect(await failing.getState().removeFromCollage("a.jpg")).toBe(false);
    expect(failing.getState()).toMatchObject({ save: "idle", takeOutFailed: true, takingOut: null });
  });

  it("selection: click, Cmd-click, Shift-click, clear; a successful add clears it (M65)", async () => {
    const order = ["a", "b", "c", "d"];
    const store = createProjectStore("P", { add: async () => true });
    store.getState().select("b", "single", order);
    store.getState().select("d", "range", order);
    expect(store.getState().selected).toEqual(["b", "c", "d"]);
    store.getState().select("c", "toggle", order);
    expect(store.getState().selected).toEqual(["b", "d"]);
    store.getState().clearSelection();
    expect(store.getState()).toMatchObject({ selected: [], selectionAnchor: null });
    store.getState().select("a", "single", order);
    await store.getState().addToCollage(["a"]);
    expect(store.getState().selected).toEqual([]);
  });

  it("deleting a selected photo takes it out of the selection", async () => {
    const store = createProjectStore("P", { remove: async () => {} });
    store.getState().select("a", "single", ["a", "b"]);
    store.getState().select("b", "toggle", ["a", "b"]);
    store.getState().askRemove("a");
    await store.getState().confirmRemove();
    expect(store.getState().selected).toEqual(["b"]);
  });
});

describe("project store: Layout setting (M58, M45)", () => {
  const settings: Settings = {
    name: "P",
    width: 64,
    height: 48,
    unit: "cm",
    dpi: 300,
    layoutSystem: "slicing",
    order: "filename",
  };
  const old: Layout = { system: "pinwheel", frames: {}, data: null };

  it("asks with the new system; Cancel: nothing saved", async () => {
    const store = createProjectStore("P", { settings: async () => ({ status: "system" }) });
    const saving = store.getState().saveSettings(settings);
    await new Promise((resolve) => setTimeout(resolve));
    expect(store.getState().settingsQuestion).toEqual({ kind: "system", system: "slicing" });
    store.getState().answerSettingsQuestion("cancel");
    expect(await saving).toEqual({ status: "cancelled" });
    expect(store.getState()).toMatchObject({ settingsQuestion: null, save: "idle", canUndoRearrange: false });
  });

  it("Rearrange: saved and undoable; the undo sends the old layout and the old system", async () => {
    const undone: unknown[] = [];
    const store = createProjectStore("P", {
      settings: async (_p, _s, { rearrange }) =>
        rearrange ? { status: "saved", name: "P", rearranged: true, previous: { layout: old, layoutSystem: "pinwheel" } } : { status: "system" },
      undo: async (...args) => (undone.push(args), true),
    });
    const saving = store.getState().saveSettings(settings);
    await new Promise((resolve) => setTimeout(resolve));
    store.getState().answerSettingsQuestion("rearrange");
    expect(await saving).toEqual({ status: "saved", name: "P" });
    expect(store.getState()).toMatchObject({ canUndoRearrange: true, undoLayout: old, undoSystem: "pinwheel" });
    expect(await store.getState().undoRearrange()).toBe(true);
    expect(undone).toEqual([["P", old, "pinwheel"]]);
    expect(store.getState()).toMatchObject({ canUndoRearrange: false, undoSystem: null });
  });
});

describe("project store: analytics events (M100)", () => {
  const ok = (imported: string[]): ImportResult => ({ ok: true, imported, duplicates: [], skipped: 0 });

  it("sends photos imported with the count only, when photos were stored", async () => {
    const track = vi.fn();
    const answers = [ok(["a.jpg", "b.jpg"]), ok([])];
    const store = createProjectStore("P", { upload: async () => answers.shift()!, track });
    await store.getState().importFiles(files);
    await store.getState().importFiles(files);
    expect(track.mock.calls).toEqual([["photos-imported", { count: 2 }]]);
  });

  it("sends nothing when the import fails", async () => {
    const track = vi.fn();
    const store = createProjectStore("P", { upload: async () => Promise.reject(new Error("x")), track });
    await store.getState().importFiles(files);
    expect(track).not.toHaveBeenCalled();
  });

  it("sends rearrange once a Rearrange is saved, not when it fails", async () => {
    const track = vi.fn();
    const answers: (Awaited<ReturnType<Rearrange>> | Error)[] = [{ previous: null }, null, new Error("x")];
    const store = createProjectStore("P", {
      rearrange: async () => {
        const next = answers.shift()!;
        if (next instanceof Error) throw next;
        return next;
      },
      track,
    });
    await store.getState().rearrange();
    await store.getState().rearrange();
    await store.getState().rearrange();
    expect(track.mock.calls).toEqual([["rearrange"]]);
  });

  it("sends export done once the export is written, not when it fails", async () => {
    const track = vi.fn();
    const answers = [async () => "exported_2026-12-11_12-00.jpg", async () => Promise.reject(new Error("x"))];
    const store = createProjectStore("P", { exportCollage: () => answers.shift()!(), track });
    await store.getState().exportCollage();
    await store.getState().exportCollage();
    expect(track.mock.calls).toEqual([["export-done"]]);
  });
});
