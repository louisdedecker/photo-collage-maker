import { describe, expect, it } from "vitest";
import { config } from "@/lib/config";
import { uploadCap } from "@/lib/import/filter";
import { POST } from "./route";

/** A request whose body fails the test if anything reads it. */
function request(headers: Record<string, string>): { request: Request; read: () => boolean } {
  let read = false;
  const body = new ReadableStream<Uint8Array>({
    pull() {
      read = true;
      throw new Error("the body was read");
    },
  }, { highWaterMark: 0 });
  const req = new Request("http://localhost/api/projects/P/photos", { method: "POST", body, headers, duplex: "half" } as RequestInit);
  return { request: req, read: () => read };
}

const ctx = { params: Promise.resolve({ name: "P" }) } as RouteContext<"/api/projects/[name]/photos">;

describe("import route upload cap (M71)", () => {
  it("answers 413 above the cap without reading the body", async () => {
    const { request: req, read } = request({ "content-length": String(uploadCap(config.maxPhotos, config.maxPhotoMb) + 1) });
    const response = await POST(req, ctx);
    expect(response.status).toBe(413);
    expect(read()).toBe(false);
  });

  it("answers 413 when the size isn't given", async () => {
    const { request: req, read } = request({});
    const response = await POST(req, ctx);
    expect(response.status).toBe(413);
    expect(read()).toBe(false);
  });
});
