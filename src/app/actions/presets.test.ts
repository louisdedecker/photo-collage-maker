import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
vi.mock("next/cache", () => ({ refresh }));

let root: string;
let actions: typeof import("./presets");

const landscape = { name: "Puzzle landscape", width: 64, height: 48, unit: "cm", dpi: 300 };
const portrait = { name: "Puzzle portrait", width: 48, height: 64, unit: "cm", dpi: 300 };
const small = { name: "Small", width: 1200, height: 800, unit: "px" as const, dpi: 72 };
const onDisk = async () => JSON.parse(await readFile(join(root, "presets.json"), "utf8"));

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), "collage-preset-actions-"));
  vi.stubEnv("PROJECTS_DIR", root);
  actions = await import("./presets");
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(root, { recursive: true, force: true });
});

beforeEach(async () => {
  refresh.mockClear();
  for (const entry of await readdir(root)) await rm(join(root, entry), { recursive: true });
});

describe("savePreset (M10)", () => {
  it("adds the preset to presets.json, returns the new list and refreshes the page", async () => {
    expect(await actions.savePreset(small)).toEqual({ ok: true, presets: [landscape, portrait, small] });
    expect(await onDisk()).toEqual([landscape, portrait, small]);
    expect(refresh).toHaveBeenCalled();
  });

  it("returns the broken name rule and saves nothing", async () => {
    expect(await actions.savePreset({ ...small, name: "PUZZLE landscape" })).toEqual({ ok: false, rule: "unique" });
    expect(await onDisk()).toEqual([landscape, portrait]);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("rejects values that don't fit presets.json", async () => {
    await expect(actions.savePreset(null as never)).rejects.toThrow();
    await expect(actions.savePreset({ ...small, name: 42 } as never)).rejects.toThrow();
    await expect(actions.savePreset({ ...small, width: -1 })).rejects.toThrow();
    await expect(actions.savePreset({ ...small, extra: "x" } as never)).resolves.toMatchObject({ ok: true });
    expect((await onDisk()).at(-1)).toEqual(small);
  });
});

describe("savePreset limits (M68, M69)", () => {
  it("refuses a preset over the size or DPI limits and saves nothing", async () => {
    await expect(actions.savePreset({ ...small, dpi: 600 })).rejects.toThrow(RangeError);
    await expect(actions.savePreset({ ...small, width: 100, height: 70, unit: "cm", dpi: 300 })).rejects.toThrow(RangeError);
    expect(await readdir(root)).toEqual([]);
  });
});

describe("deletePreset (M11)", () => {
  it("removes the preset, default ones included, and refreshes the page", async () => {
    expect(await actions.deletePreset("Puzzle landscape")).toEqual([portrait]);
    expect(await onDisk()).toEqual([portrait]);
    expect(refresh).toHaveBeenCalled();
  });

  it("rejects a name that isn't a string", async () => {
    await expect(actions.deletePreset(42 as never)).rejects.toThrow();
  });
});
