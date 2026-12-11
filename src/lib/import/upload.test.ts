import { describe, expect, it } from "vitest";
import { encodeEvent, readEvents, type ImportEvent } from "./events";
import { DropTooBig, ImportFailed, uploadDrop } from "./upload";
import type { ImportResult } from "./index";

const result: ImportResult = { ok: true, imported: ["a.jpg"], duplicates: [], skipped: 1 };

/** A stream that hands over `text` in the given chunk sizes, so lines get split across chunks. */
function streamOf(text: string, chunk = 7): ReadableStream<Uint8Array> {
  const bytes = new TextEncoder().encode(text);
  return new ReadableStream({
    start(controller) {
      for (let i = 0; i < bytes.length; i += chunk) controller.enqueue(bytes.slice(i, i + chunk));
      controller.close();
    },
  });
}

async function collect(stream: ReadableStream<Uint8Array>): Promise<ImportEvent[]> {
  const events: ImportEvent[] = [];
  for await (const event of readEvents(stream)) events.push(event);
  return events;
}

describe("import events", () => {
  it("reads back what was encoded, one event per line, across chunk borders", async () => {
    const events: ImportEvent[] = [
      { type: "progress", done: 0, total: 2 },
      { type: "progress", done: 1, total: 2 },
      { type: "result", result },
    ];
    expect(await collect(streamOf(events.map(encodeEvent).join(""), 5))).toEqual(events);
  });

  it("reads a last line without a newline", async () => {
    expect(await collect(streamOf(JSON.stringify({ type: "result", result })))).toEqual([{ type: "result", result }]);
  });
});

type Call = { url: string; form: FormData };

function fakeFetch(response: () => Response) {
  const calls: Call[] = [];
  const fetch = async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), form: init?.body as FormData });
    return response();
  };
  return { fetch: fetch as typeof globalThis.fetch, calls };
}

const picked = (path: string, text = "x") => ({ path, file: new File([text], path.split("/").pop()!) });

describe("uploadDrop", () => {
  it("sends the whole drop as one request, each file under its path in the drop (M17, M24)", async () => {
    const body = [encodeEvent({ type: "progress", done: 0, total: 1 }), encodeEvent({ type: "result", result })].join("");
    const { fetch, calls } = fakeFetch(() => new Response(streamOf(body)));
    const progress: [number, number][] = [];

    const answer = await uploadDrop("Summer 2026", [picked("trip/day 1/a.jpg"), picked("b.png")], {
      fetch,
      onProgress: (done, total) => progress.push([done, total]),
    });

    expect(answer).toEqual(result);
    expect(progress).toEqual([[0, 1]]);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("/api/projects/Summer%202026/photos");
    const files = calls[0].form.getAll("files") as File[];
    expect(files.map((f) => f.name)).toEqual(["trip/day 1/a.jpg", "b.png"]);
  });

  it("passes on waiting for another import, then its start, before the progress (M77)", async () => {
    const body = [
      encodeEvent({ type: "waiting" }),
      encodeEvent({ type: "started" }),
      encodeEvent({ type: "progress", done: 0, total: 1 }),
      encodeEvent({ type: "result", result }),
    ].join("");
    const { fetch } = fakeFetch(() => new Response(streamOf(body)));
    const log: string[] = [];
    await uploadDrop("P", [picked("a.jpg")], {
      fetch,
      onWaiting: () => log.push("waiting"),
      onStarted: () => log.push("started"),
      onProgress: (done, total) => log.push(`${done}/${total}`),
    });
    expect(log).toEqual(["waiting", "started", "0/1"]);
  });

  it("sends the stored names to overwrite (M23)", async () => {
    const { fetch, calls } = fakeFetch(() => new Response(streamOf(encodeEvent({ type: "result", result }))));
    await uploadDrop("P", [picked("a.jpg"), picked("IMG_1.heic")], { fetch, overwrite: ["a.jpg", "IMG_1.jpg"] });
    expect(calls[0].form.getAll("overwrite")).toEqual(["a.jpg", "IMG_1.jpg"]);
  });

  it("passes the limit answer through (M24)", async () => {
    const limit: ImportResult = { ok: false, reason: "limit", limit: 100, fit: 10, photos: 25, skipped: 0 };
    const { fetch } = fakeFetch(() => new Response(streamOf(encodeEvent({ type: "result", result: limit }))));
    expect(await uploadDrop("P", [picked("a.jpg")], { fetch })).toEqual(limit);
  });

  it("fails on an error status, an error event, or a stream without a result", async () => {
    const cases = [
      () => Response.json({ error: "nope" }, { status: 404 }),
      () => new Response(streamOf(encodeEvent({ type: "error", message: "disk full" }))),
      () => new Response(streamOf(encodeEvent({ type: "progress", done: 0, total: 1 }))),
    ];
    for (const response of cases) {
      const { fetch } = fakeFetch(response);
      await expect(uploadDrop("P", [picked("a.jpg")], { fetch })).rejects.toBeInstanceOf(ImportFailed);
    }
  });

  it("sends only the photos under the size limit, and adds the files left out to the answer (M71)", async () => {
    const answer: ImportResult = { ok: true, imported: ["a.jpg"], duplicates: [], skipped: 0 };
    const { fetch, calls } = fakeFetch(() => new Response(streamOf(encodeEvent({ type: "result", result: answer }))));
    const big = { path: "big.jpg", file: new File([new Uint8Array(1_000_001)], "big.jpg") };

    const result = await uploadDrop("P", [picked("a.jpg"), big, picked("notes.txt"), picked(".DS_Store")], { fetch, maxPhotoMb: 1 });

    expect((calls[0].form.getAll("files") as File[]).map((f) => f.name)).toEqual(["a.jpg"]);
    expect(result).toEqual({ ...answer, skipped: 2, tooBig: { files: 1, limitMb: 1 } });
  });

  it("sends nothing when no file of the drop can be imported (M71)", async () => {
    const { fetch, calls } = fakeFetch(() => {
      throw new Error("no request expected");
    });
    const result = await uploadDrop("P", [picked("notes.txt"), { path: "b.jpg", file: new File([new Uint8Array(20)], "b.jpg") }], {
      fetch,
      maxPhotoMb: 0.00001,
    });
    expect(calls).toHaveLength(0);
    expect(result).toEqual({ ok: true, imported: [], duplicates: [], skipped: 1, tooBig: { files: 1, limitMb: 0.00001 } });
  });

  it("fails with DropTooBig when the route refuses the request size (413, M71)", async () => {
    const { fetch } = fakeFetch(() => Response.json({ error: "too big" }, { status: 413 }));
    const failure = uploadDrop("P", [picked("a.jpg")], { fetch });
    await expect(failure).rejects.toBeInstanceOf(DropTooBig);
    await expect(failure).rejects.toBeInstanceOf(ImportFailed);
  });

  it("fails when the request itself fails", async () => {
    const fetch = (async () => {
      throw new TypeError("network");
    }) as typeof globalThis.fetch;
    await expect(uploadDrop("P", [picked("a.jpg")], { fetch })).rejects.toBeInstanceOf(ImportFailed);
  });
});
