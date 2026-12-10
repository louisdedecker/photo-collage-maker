import { describe, expect, it } from "vitest";
import type { ImportResult } from "@/lib/import";
import type { PickedFile } from "@/lib/import/drop";
import { createProjectStore, type Upload } from "./project-store";

const picked = (path: string): PickedFile => ({ file: new File(["x"], path.split("/").pop()!), path });
const files: PickedFile[] = [picked("a.jpg")];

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
        return new Promise((resolve) => (finish = resolve));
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
    const store = createProjectStore("P", { rearrange: async () => false });
    expect(await store.getState().rearrange()).toBe(false);
    expect(store.getState()).toMatchObject({ rearranging: false, save: "idle", rearrangeFailed: false });
  });
});
