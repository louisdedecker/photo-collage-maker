import { describe, expect, it } from "vitest";
import type { ImportResult } from "@/lib/import";
import type { PickedFile } from "@/lib/import/drop";
import { createProjectStore, type Upload } from "./project-store";

const files: PickedFile[] = [{ file: new File(["x"], "a.jpg"), path: "a.jpg" }];

/** An upload the test finishes by hand, with progress steps in between. */
function controlledUpload() {
  let finish!: (result: ImportResult) => void;
  let fail!: (error: Error) => void;
  let progress!: (done: number, total: number) => void;
  const upload: Upload = (_project, _files, options) => {
    progress = options!.onProgress!;
    return new Promise((resolve, reject) => {
      finish = resolve;
      fail = reject;
    });
  };
  return { upload, finish: (r: ImportResult) => finish(r), fail: (e: Error) => fail(e), progress: (d: number, t: number) => progress(d, t) };
}

describe("project store: import", () => {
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

  it("ignores a drop while another import runs, and an empty drop", async () => {
    const control = controlledUpload();
    const store = createProjectStore("P", { upload: control.upload });
    expect(await store.getState().importFiles([])).toBeNull();
    expect(store.getState().importing).toBeNull();
    void store.getState().importFiles(files);
    expect(await store.getState().importFiles(files)).toBeNull();
  });
});
