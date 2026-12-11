import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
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

describe("createProject (M2, M3)", () => {
  const settings = { name: "Test", width: 64, height: 48, unit: "cm", dpi: 300, layoutSystem: "pinwheel", order: "filename" } as const;

  it("creates the folder with settings.json and the three empty folders", async () => {
    expect(await actions.createProject(settings)).toEqual({ ok: true, name: "Test" });
    expect((await readdir(join(root, "Test"))).sort()).toEqual(["exports", "settings.json", "sources", "thumbnails"]);
    for (const folder of ["exports", "sources", "thumbnails"]) expect(await readdir(join(root, "Test", folder))).toEqual([]);
    expect(JSON.parse(await readFile(join(root, "Test", "settings.json"), "utf8"))).toEqual(settings);
    expect(refresh).toHaveBeenCalled();
  });

  it("trims the name and keeps the chosen layout system and order", async () => {
    const result = await actions.createProject({ ...settings, name: "  Slices ", layoutSystem: "slicing", order: "free" });
    expect(result).toEqual({ ok: true, name: "Slices" });
    const saved = JSON.parse(await readFile(join(root, "Slices", "settings.json"), "utf8"));
    expect(saved).toMatchObject({ name: "Slices", layoutSystem: "slicing", order: "free" });
  });

  it.each([
    ["", "required"],
    ["   ", "required"],
    ["a:b", "forbidden"],
    ["SUMMER", "unique"],
  ])("refuses %j: rule %s, nothing created", async (name, rule) => {
    expect(await actions.createProject({ ...settings, name })).toEqual({ ok: false, rule });
    expect((await readdir(root)).sort()).toEqual(["Summer", "Winter"]);
    expect(refresh).not.toHaveBeenCalled();
  });

  it.each([
    ["a width of 0", { width: 0 }],
    ["a missing height", { height: Number.NaN }],
    ["a DPI that isn't whole", { dpi: 72.5 }],
    ["an unknown unit", { unit: "mm" }],
    ["an unknown layout system", { layoutSystem: "grid" }],
    ["a DPI over 300 (M69)", { dpi: 301 }],
    ["a DPI under 72 (M69)", { dpi: 71 }],
    ["an export over 43 MP (M68)", { width: 100, height: 70 }],
  ])("rejects %s, nothing created", async (_, change) => {
    await expect(actions.createProject({ ...settings, ...change } as never)).rejects.toThrow();
    expect((await readdir(root)).sort()).toEqual(["Summer", "Winter"]);
  });

  it("rejects values that aren't an object", async () => {
    await expect(actions.createProject("Test" as never)).rejects.toThrow();
  });
});
