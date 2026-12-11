import { describe, expect, it } from "vitest";
import { createSlot, sharedSlot } from "./index";

/** A job the test finishes by hand. */
function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => ((resolve = res), (reject = rej)));
  return { promise, resolve, reject };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("one slot (M72, M77)", () => {
  it("two jobs started together run one after the other; only the second waits", async () => {
    const slot = createSlot();
    const log: string[] = [];
    const first = deferred();
    const second = deferred();
    const a = slot.run(async () => (log.push("a starts"), await first.promise, log.push("a ends"), "a"), {
      onWait: () => log.push("a waits"),
    });
    const b = slot.run(async () => (log.push("b starts"), await second.promise, log.push("b ends"), "b"), {
      onWait: () => log.push("b waits"),
    });
    await tick();
    expect(log).toEqual(["b waits", "a starts"]);
    second.resolve();
    await tick();
    expect(log).toEqual(["b waits", "a starts"]);
    first.resolve();
    expect(await a).toBe("a");
    expect(await b).toBe("b");
    expect(log).toEqual(["b waits", "a starts", "a ends", "b starts", "b ends"]);
  });

  it("a failed job frees the slot: the next one runs, and its error reaches only its caller", async () => {
    const slot = createSlot();
    const failing = slot.run(async () => {
      throw new Error("disk full");
    });
    const next = slot.run(async () => "ok");
    await expect(failing).rejects.toThrow("disk full");
    expect(await next).toBe("ok");
    expect(slot.busy).toBe(false);
  });

  it("a job that throws at once frees the slot too", async () => {
    const slot = createSlot();
    const failing = slot.run(() => {
      throw new Error("bad");
    });
    await expect(failing).rejects.toThrow("bad");
    let waited = false;
    expect(await slot.run(async () => 1, { onWait: () => (waited = true) })).toBe(1);
    expect(waited).toBe(false);
  });

  it("busy while a job runs or waits, free after", async () => {
    const slot = createSlot();
    expect(slot.busy).toBe(false);
    const job = deferred();
    const running = slot.run(() => job.promise);
    expect(slot.busy).toBe(true);
    job.resolve();
    await running;
    expect(slot.busy).toBe(false);
  });

  it("two slots don't wait for each other (an import and an export side by side)", async () => {
    const exports = createSlot();
    const imports = createSlot();
    const job = deferred();
    const running = exports.run(() => job.promise);
    let waited = false;
    expect(await imports.run(async () => "imported", { onWait: () => (waited = true) })).toBe("imported");
    expect(waited).toBe(false);
    job.resolve();
    await running;
  });

  it("a shared slot is the same for the same key, across module copies", () => {
    expect(sharedSlot("test-export")).toBe(sharedSlot("test-export"));
    expect(sharedSlot("test-export")).not.toBe(sharedSlot("test-import"));
  });
});
