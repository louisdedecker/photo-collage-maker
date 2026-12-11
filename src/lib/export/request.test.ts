import { describe, expect, it } from "vitest";
import { encodeExportEvent, type ExportEvent } from "./events";
import { downloadUrl, ExportDiskFull, ExportFailed, ExportProjectFull, requestExport } from "./request";

/** The export route's streamed answer, in small chunks. */
function streamed(...events: ExportEvent[]): Response {
  const text = events.map(encodeExportEvent).join("");
  const bytes = new TextEncoder().encode(text);
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (let i = 0; i < bytes.length; i += 7) controller.enqueue(bytes.subarray(i, i + 7));
        controller.close();
      },
    }),
  );
}

describe("export from the browser (M50)", () => {
  it("posts to the project's export route and answers the file name", async () => {
    const calls: { url: string; method?: string }[] = [];
    const fetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method });
      return streamed({ type: "started" }, { type: "result", file: "exported_2026-12-10_14-32.jpg" });
    }) as typeof globalThis.fetch;
    expect(await requestExport("My trip", { fetch })).toBe("exported_2026-12-10_14-32.jpg");
    expect(calls).toEqual([{ url: "/api/projects/My%20trip/export", method: "POST" }]);
  });

  it("an error answer or a network error fails", async () => {
    const refused = (async () => Response.json({ error: "no layout" }, { status: 409 })) as typeof globalThis.fetch;
    await expect(requestExport("P", { fetch: refused })).rejects.toBeInstanceOf(ExportFailed);
    const offline = (async () => {
      throw new TypeError("offline");
    }) as typeof globalThis.fetch;
    await expect(requestExport("P", { fetch: offline })).rejects.toBeInstanceOf(ExportFailed);
    const odd = (async () => Response.json({})) as typeof globalThis.fetch;
    await expect(requestExport("P", { fetch: odd })).rejects.toBeInstanceOf(ExportFailed);
    const error = (async () => streamed({ type: "started" }, { type: "error", reason: "failed" })) as typeof globalThis.fetch;
    await expect(requestExport("P", { fetch: error })).rejects.toBeInstanceOf(ExportFailed);
    const cut = (async () => streamed({ type: "waiting" })) as typeof globalThis.fetch;
    await expect(requestExport("P", { fetch: cut })).rejects.toBeInstanceOf(ExportFailed);
  });

  it("too little disk space, before or after the wait, is an ExportDiskFull (M75)", async () => {
    const refused = (async () => Response.json({ error: "Not enough disk space" }, { status: 507 })) as typeof globalThis.fetch;
    await expect(requestExport("P", { fetch: refused })).rejects.toBeInstanceOf(ExportDiskFull);
    const later = (async () => streamed({ type: "started" }, { type: "error", reason: "disk-full" })) as typeof globalThis.fetch;
    await expect(requestExport("P", { fetch: later })).rejects.toBeInstanceOf(ExportDiskFull);
    const other = (async () => streamed({ type: "error", reason: "failed" })) as typeof globalThis.fetch;
    await expect(requestExport("P", { fetch: other })).rejects.not.toBeInstanceOf(ExportDiskFull);
  });

  it("a full project, before or after the wait, is an ExportProjectFull (M76)", async () => {
    const refused = (async () =>
      Response.json({ error: "The project is full", reason: "project-full" }, { status: 507 })) as typeof globalThis.fetch;
    await expect(requestExport("P", { fetch: refused })).rejects.toBeInstanceOf(ExportProjectFull);
    const later = (async () => streamed({ type: "started" }, { type: "error", reason: "project-full" })) as typeof globalThis.fetch;
    await expect(requestExport("P", { fetch: later })).rejects.toBeInstanceOf(ExportProjectFull);
    const disk = (async () => Response.json({ error: "Not enough disk space", reason: "disk-full" }, { status: 507 })) as typeof globalThis.fetch;
    await expect(requestExport("P", { fetch: disk })).rejects.toBeInstanceOf(ExportDiskFull);
  });

  it("passes on the wait: onWaiting when another export runs, onStarted when this one is drawn (M72)", async () => {
    const seen: string[] = [];
    const fetch = (async () =>
      streamed({ type: "waiting" }, { type: "started" }, { type: "result", file: "x.jpg" })) as typeof globalThis.fetch;
    const file = await requestExport("P", {
      fetch,
      onWaiting: () => seen.push("waiting"),
      onStarted: () => seen.push("started"),
    });
    expect(file).toBe("x.jpg");
    expect(seen).toEqual(["waiting", "started"]);
  });

  it("the download address of an export, names escaped", () => {
    expect(downloadUrl("My trip", "exported_2026-12-10_14-32.jpg")).toBe(
      "/api/projects/My%20trip/exports/exported_2026-12-10_14-32.jpg",
    );
    expect(downloadUrl("a#b", "x y.jpg")).toBe("/api/projects/a%23b/exports/x%20y.jpg");
  });
});
