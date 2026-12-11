import { afterEach, describe, expect, it, vi } from "vitest";
import { createSlot } from "@/lib/queue";
import type { ExportEvent } from "./events";
import type { ExportResult } from "./index";
import { exportInTurn } from "./queued";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => ((resolve = res), (reject = rej)));
  return { promise, resolve, reject };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("one export at a time (M72)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("two exports started together run one after the other: the second says it waits, then starts", async () => {
    const slot = createSlot();
    const first = deferred<ExportResult>();
    const second = deferred<ExportResult>();
    const a: ExportEvent[] = [];
    const b: ExportEvent[] = [];
    let secondStarted = false;
    const runA = exportInTurn(slot, () => first.promise, (e) => a.push(e));
    const runB = exportInTurn(slot, () => ((secondStarted = true), second.promise), (e) => b.push(e));
    await tick();
    expect(a).toEqual([{ type: "started" }]);
    expect(b).toEqual([{ type: "waiting" }]);
    expect(secondStarted).toBe(false);

    first.resolve({ ok: true, file: "exported_a.jpg" });
    await runA;
    await tick();
    expect(a).toEqual([{ type: "started" }, { type: "result", file: "exported_a.jpg" }]);
    expect(b).toEqual([{ type: "waiting" }, { type: "started" }]);

    second.resolve({ ok: true, file: "exported_b.jpg" });
    await runB;
    expect(b).toEqual([{ type: "waiting" }, { type: "started" }, { type: "result", file: "exported_b.jpg" }]);
  });

  it("a failed export frees the slot: it answers an error, the next one runs", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const slot = createSlot();
    const a: ExportEvent[] = [];
    const b: ExportEvent[] = [];
    const runA = exportInTurn(slot, () => Promise.reject(new Error("sharp failed")), (e) => a.push(e));
    const runB = exportInTurn(slot, async () => ({ ok: true, file: "exported_b.jpg" }) as const, (e) => b.push(e));
    await Promise.all([runA, runB]);
    expect(a).toEqual([{ type: "started" }, { type: "error", reason: "failed" }]);
    expect(b).toEqual([{ type: "waiting" }, { type: "started" }, { type: "result", file: "exported_b.jpg" }]);
    expect(slot.busy).toBe(false);
  });

  it("a project that changed while it waited (no layout, too big) answers its reason", async () => {
    const events: ExportEvent[] = [];
    await exportInTurn(createSlot(), async () => ({ ok: false, reason: "no-layout" }) as const, (e) => events.push(e));
    expect(events.at(-1)).toEqual({ type: "error", reason: "no-layout" });
  });

  it("a browser that left (send throws) cancels nothing: the export still runs to the end (§6 Waiting export)", async () => {
    const slot = createSlot();
    let ran = false;
    await exportInTurn(
      slot,
      async (): Promise<ExportResult> => ((ran = true), { ok: true, file: "x.jpg" }),
      () => {
        throw new TypeError("Invalid state: Controller is already closed");
      },
    );
    expect(ran).toBe(true);
    expect(slot.busy).toBe(false);
  });
});
