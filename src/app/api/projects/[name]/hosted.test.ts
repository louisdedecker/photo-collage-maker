/**
 * The project routes in the hosted mode (spec M95): import, thumbnail, export and download answer
 * 404 for a session that isn't alive, even while its folder is still on disk; an alive session's
 * project is served as in the local mode.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const HOUR = 60 * 60 * 1000;
let root: string;

async function load() {
  vi.resetModules();
  vi.stubEnv("PROJECTS_DIR", root);
  vi.stubEnv("APP_MODE", "hosted_single_session");
  vi.stubEnv("SESSION_HOURS", "4");
  vi.stubEnv("MIN_FREE_DISK_MB", "1");
  const { createStorage } = await import("@/lib/storage");
  const { createSession } = await import("@/lib/sessions");
  const storage = createStorage(root);
  /** A session started `hoursAgo`, with one photo and one export. */
  const start = async (hoursAgo: number) => {
    const { id } = await createSession(storage, { sessionHours: 4, now: new Date(Date.now() - hoursAgo * HOUR) });
    await storage.savePhoto(id, { name: "IMG_1.jpg", source: new Uint8Array([1]), thumbnail: new Uint8Array([1]), width: 4000, height: 3000 });
    const file = await storage.saveExport(id, "exported.jpg", new Uint8Array([1]));
    return { id, file };
  };
  return {
    start,
    photos: (await import("./photos/route")).POST,
    thumbnail: (await import("./thumbnails/[photo]/route")).GET,
    exportRoute: (await import("./export/route")).POST,
    download: (await import("./exports/[file]/route")).GET,
  };
}

function importRequest(id: string): Request {
  const form = new FormData();
  form.append("files", new File([new Uint8Array([1])], "IMG_2.jpg", { type: "image/jpeg" }));
  const body = new Response(form);
  return new Request(`http://localhost/api/projects/${id}/photos`, {
    method: "POST",
    body: form,
    headers: { "content-length": "1000", "content-type": body.headers.get("content-type")! },
  });
}

const ctx = <T extends object>(params: T) => ({ params: Promise.resolve(params) }) as never;
const get = (url: string) => new Request(`http://localhost${url}`);

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "collage-hosted-routes-"));
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

describe("project routes, hosted mode (M95)", () => {
  it("answer 404 for an expired session", async () => {
    const { start, photos, thumbnail, exportRoute, download } = await load();
    const { id, file } = await start(5);
    expect((await photos(importRequest(id), ctx({ name: id }))).status).toBe(404);
    expect((await thumbnail(get("/t"), ctx({ name: id, photo: "IMG_1.jpg" }))).status).toBe(404);
    expect((await exportRoute(get("/e"), ctx({ name: id }))).status).toBe(404);
    expect((await download(get("/d"), ctx({ name: id, file }))).status).toBe(404);
  });

  it("answer 404 for an unknown or malformed session ID", async () => {
    const { thumbnail, exportRoute } = await load();
    expect((await thumbnail(get("/t"), ctx({ name: crypto.randomUUID(), photo: "IMG_1.jpg" }))).status).toBe(404);
    expect((await exportRoute(get("/e"), ctx({ name: "abc" }))).status).toBe(404);
  });

  it("serve an alive session's files", async () => {
    const { start, thumbnail, exportRoute, download } = await load();
    const { id, file } = await start(0);
    expect((await thumbnail(get("/t"), ctx({ name: id, photo: "IMG_1.jpg" }))).status).toBe(200);
    expect((await download(get("/d"), ctx({ name: id, file }))).status).toBe(200);
    // No layout yet: past the session check, the export answers "no layout" (M52).
    expect((await exportRoute(get("/e"), ctx({ name: id }))).status).toBe(409);
  });
});
