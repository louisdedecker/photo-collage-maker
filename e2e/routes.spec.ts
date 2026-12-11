import { expect, test } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { addProject, projectPath, resetProjects } from "./projects-dir";

/** Safe file names in routes (M74): only a plain name of a photo in the list, or of a file in `exports/`, is served. */
test.beforeEach(async () => {
  await resetProjects();
  await addProject("Trip");
  const dir = projectPath("Trip");
  for (const folder of ["sources", "thumbnails", "exports"]) await mkdir(join(dir, folder), { recursive: true });
  await writeFile(join(dir, "layout.json"), JSON.stringify({ photos: { "IMG_1.jpg": { width: 4, height: 3 } } }));
  await writeFile(join(dir, "thumbnails", "IMG_1.jpg"), "thumbnail");
  await writeFile(join(dir, "thumbnails", "stray.jpg"), "not in the photo list");
  await writeFile(join(dir, "exports", "exported_2026-12-11_10-00.jpg"), "export");
  await writeFile(projectPath("presets.json"), "[]");
});

test("a path out of the project folder, a hidden file or a photo not in the list: 404; real files still served", async ({ request }) => {
  for (const path of [
    "/api/projects/Trip/thumbnails/..%2Fsettings.json",
    "/api/projects/Trip/exports/..%2F..%2Fpresets.json",
    "/api/projects/Trip/thumbnails/..%2F..%2Fpresets.json",
    "/api/projects/Trip/exports/..%2Fsettings.json",
    "/api/projects/Trip/thumbnails/.hidden",
    "/api/projects/Trip/thumbnails/stray.jpg",
    "/api/projects/Trip/thumbnails/%2Fetc%2Fpasswd",
    "/api/projects/..%2FTrip/thumbnails/IMG_1.jpg",
    "/api/projects/Trip/exports/missing.jpg",
  ]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(404);
  }

  const thumbnail = await request.get("/api/projects/Trip/thumbnails/IMG_1.jpg");
  expect(thumbnail.status()).toBe(200);
  expect(await thumbnail.text()).toBe("thumbnail");
  const exported = await request.get("/api/projects/Trip/exports/exported_2026-12-11_10-00.jpg");
  expect(exported.status()).toBe(200);
  expect(await exported.text()).toBe("export");
});

test("in the local mode a session address is not found, a project page still opens (M80)", async ({ request }) => {
  expect((await request.get(`/s/${crypto.randomUUID()}`)).status()).toBe(404);
  expect((await request.get("/projects/Trip")).status()).toBe(200);
});

test("the legal page is not found in the local mode (M97)", async ({ request }) => {
  expect((await request.get("/legal")).status()).toBe(404);
});
