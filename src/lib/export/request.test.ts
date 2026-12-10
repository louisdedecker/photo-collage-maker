import { describe, expect, it } from "vitest";
import { downloadUrl, ExportFailed, requestExport } from "./request";

describe("export from the browser (M50)", () => {
  it("posts to the project's export route and answers the file name", async () => {
    const calls: { url: string; method?: string }[] = [];
    const fetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method });
      return Response.json({ file: "exported_2026-12-10_14-32.jpg" });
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
  });

  it("the download address of an export, names escaped", () => {
    expect(downloadUrl("My trip", "exported_2026-12-10_14-32.jpg")).toBe(
      "/api/projects/My%20trip/exports/exported_2026-12-10_14-32.jpg",
    );
    expect(downloadUrl("a#b", "x y.jpg")).toBe("/api/projects/a%23b/exports/x%20y.jpg");
  });
});
