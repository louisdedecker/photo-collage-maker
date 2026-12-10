import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/cache", () => ({ refresh }));

let root: string;
let actions: typeof import("./projects");

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "collage-actions-"));
  vi.stubEnv("PROJECTS_DIR", root);
  actions = await import("./projects");
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

beforeEach(async () => {
  refresh.mockClear();
  for (const entry of await readdir(root)) await rm(join(root, entry), { recursive: true });
  for (const name of ["Summer", "Winter"]) {
    await mkdir(join(root, name));
    await writeFile(
      join(root, name, "settings.json"),
      JSON.stringify({ name, width: 64, height: 48, unit: "cm", dpi: 300 }),
    );
  }
});

describe("renameProject (M3, M4)", () => {
  it("renames the folder and refreshes the page", async () => {
    expect(await actions.renameProject("Summer", "Summer 2026")).toEqual({ ok: true, name: "Summer 2026" });
    expect((await readdir(root)).sort()).toEqual(["Summer 2026", "Winter"]);
    expect(refresh).toHaveBeenCalled();
  });

  it.each([
    ["", "required"],
    ["a/b", "forbidden"],
    ["winter", "unique"],
  ])("refuses %j: rule %s, nothing renamed", async (to, rule) => {
    expect(await actions.renameProject("Summer", to)).toEqual({ ok: false, rule });
    expect((await readdir(root)).sort()).toEqual(["Summer", "Winter"]);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("rejects values that aren't strings", async () => {
    await expect(actions.renameProject("Summer", 42 as unknown as string)).rejects.toThrow();
  });
});

describe("deleteProject (M6)", () => {
  it("removes the folder and refreshes the page", async () => {
    await actions.deleteProject("Winter");
    expect(await readdir(root)).toEqual(["Summer"]);
    expect(refresh).toHaveBeenCalled();
  });

  it("a project that is already gone is not an error", async () => {
    await actions.deleteProject("Autumn");
    expect((await readdir(root)).sort()).toEqual(["Summer", "Winter"]);
  });
});
