import { afterEach, describe, expect, it, vi } from "vitest";
import { exportInTurn } from "@/lib/export/queued";
import type { ExportResult } from "@/lib/export";
import { createSlot, sharedSlot } from "@/lib/queue";
import type { ImportEvent } from "./events";
import type { ImportResult } from "./index";
import { importInTurn } from "./queued";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => ((resolve = res), (reject = rej)));
  return { promise, resolve, reject };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

const imported = (name: string): ImportResult => ({ ok: true, imported: [name], duplicates: [], skipped: 0 });

describe("one import at a time (M77)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("two imports started together run one after the other: the second says it waits, then starts", async () => {
    const slot = createSlot();
    const first = deferred<ImportResult>();
    const second = deferred<ImportResult>();
    const a: ImportEvent[] = [];
    const b: ImportEvent[] = [];
    let secondStarted = false;
    const runA = importInTurn(slot, () => first.promise, (e) => a.push(e));
    const runB = importInTurn(slot, () => ((secondStarted = true), second.promise), (e) => b.push(e));
    await tick();
    expect(a).toEqual([{ type: "started" }]);
    expect(b).toEqual([{ type: "waiting" }]);
    expect(secondStarted).toBe(false);

    first.resolve(imported("a.jpg"));
    await runA;
    await tick();
    expect(a).toEqual([{ type: "started" }, { type: "result", result: imported("a.jpg") }]);
    expect(b).toEqual([{ type: "waiting" }, { type: "started" }]);

    second.resolve(imported("b.jpg"));
    await runB;
    expect(b).toEqual([{ type: "waiting" }, { type: "started" }, { type: "result", result: imported("b.jpg") }]);
  });

  it("a failed import frees the slot: it answers an error, the next one runs", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const slot = createSlot();
    const a: ImportEvent[] = [];
    const b: ImportEvent[] = [];
    const runA = importInTurn(slot, () => Promise.reject(new Error("heic failed")), (e) => a.push(e));
    const runB = importInTurn(slot, async () => imported("b.jpg"), (e) => b.push(e));
    await Promise.all([runA, runB]);
    expect(a).toEqual([{ type: "started" }, { type: "error", message: "heic failed" }]);
    expect(b).toEqual([{ type: "waiting" }, { type: "started" }, { type: "result", result: imported("b.jpg") }]);
    expect(slot.busy).toBe(false);
  });

  it("a browser that left (send throws) cancels nothing: the import still runs to the end", async () => {
    const slot = createSlot();
    let ran = false;
    await importInTurn(
      slot,
      async () => ((ran = true), imported("a.jpg")),
      () => {
        throw new TypeError("Invalid state: Controller is already closed");
      },
    );
    expect(ran).toBe(true);
    expect(slot.busy).toBe(false);
  });

  it("an import and an export run side by side: the import slot doesn't wait for the export slot (§6 Queues)", async () => {
    const exporting = deferred<ExportResult>();
    const runExport = exportInTurn(sharedSlot("export"), () => exporting.promise, () => {});
    await tick();
    const events: ImportEvent[] = [];
    await importInTurn(sharedSlot("import"), async () => imported("a.jpg"), (e) => events.push(e));
    expect(events).toEqual([{ type: "started" }, { type: "result", result: imported("a.jpg") }]);
    exporting.resolve({ ok: true, file: "x.jpg" });
    await runExport;
  });
});
