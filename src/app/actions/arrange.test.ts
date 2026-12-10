import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/cache", () => ({ refresh }));

let root: string;
let actions: typeof import("./arrange");
// Loaded after PROJECTS_DIR is set: `@/lib/storage` reads the config when it loads.
let createStorage: typeof import("@/lib/storage").createStorage;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "collage-arrange-actions-"));
  vi.stubEnv("PROJECTS_DIR", root);
  actions = await import("./arrange");
  ({ createStorage } = await import("@/lib/storage"));
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

beforeEach(async () => {
  refresh.mockClear();
  await rm(join(root, "Trip"), { recursive: true, force: true });
  const storage = createStorage(root);
  await storage.createProject({ name: "Trip", width: 64, height: 48, unit: "cm", dpi: 300, layoutSystem: "pinwheel", order: "filename" });
});

const layoutFile = async () => JSON.parse(await readFile(join(root, "Trip", "layout.json"), "utf8"));

async function addPhotos(count: number) {
  const storage = createStorage(root);
  for (let i = 1; i <= count; i++) {
    await storage.savePhoto("Trip", { name: `IMG_${i}.jpg`, source: new Uint8Array([1]), thumbnail: new Uint8Array([1]), width: 4000, height: 3000 });
  }
}

describe("rearrangeProject (M31)", () => {
  it("saves a layout for every photo and refreshes the page", async () => {
    await addPhotos(6);
    expect(await actions.rearrangeProject("Trip")).toBe(true);
    expect(Object.keys((await layoutFile()).frames)).toHaveLength(6);
    expect(refresh).toHaveBeenCalled();
  });

  it("each call uses a new seed: the layouts differ", async () => {
    await addPhotos(20);
    const seen = new Set<string>();
    for (let i = 0; i < 3; i++) {
      await actions.rearrangeProject("Trip");
      seen.add(JSON.stringify((await layoutFile()).frames));
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it("without photos: nothing saved, no refresh", async () => {
    expect(await actions.rearrangeProject("Trip")).toBe(false);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("rejects a name that isn't a string", async () => {
    await expect(actions.rearrangeProject(42 as unknown as string)).rejects.toThrow();
  });
});
