/**
 * File storage rooted at one folder (spec §2 Files, not a database; §5 Data):
 * one sub-folder per project, plus the shared `presets.json`.
 */
import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { z } from "zod";
import type { Layout } from "@/lib/layout";
import { checkProjectName, FORBIDDEN_NAME_CHARS, PRESETS_FILE, type NameRule } from "./names";
import { addPreset as withPreset, removePreset, type PresetResult } from "./presets";
import { layoutSchema, presetsSchema, settingsSchema, type Preset, type Settings } from "./schemas";

/** `not-found`: no such project. `invalid`: a file or value that doesn't match its shape. `bad-name`: a name that would leave the projects folder. */
export type StorageErrorKind = "not-found" | "invalid" | "bad-name";

export class StorageError extends Error {
  constructor(
    readonly kind: StorageErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "StorageError";
  }
}

/** Create and rename say which name rule failed, so a form can show it (M3). */
export type NameResult = { ok: true; name: string } | { ok: false; rule: NameRule };

export const DEFAULT_PRESETS: Preset[] = [
  { name: "Puzzle landscape", width: 64, height: 48, unit: "cm", dpi: 300 },
  { name: "Puzzle portrait", width: 48, height: 64, unit: "cm", dpi: 300 },
];

/** The project sub-folders, created empty with a new project (M2). */
export const PROJECT_FOLDERS = ["sources", "thumbnails", "exports"] as const;

const SETTINGS_FILE = "settings.json";
const LAYOUT_FILE = "layout.json";

export type Storage = ReturnType<typeof createStorage>;

export function createStorage(root: string) {
  function projectDir(name: string): string {
    if (name === "" || name.startsWith(".") || FORBIDDEN_NAME_CHARS.some((c) => name.includes(c))) {
      throw new StorageError("bad-name", `Not a project name: ${JSON.stringify(name)}`);
    }
    return join(root, name);
  }

  async function isDir(path: string): Promise<boolean> {
    try {
      return (await stat(path)).isDirectory();
    } catch {
      return false;
    }
  }

  async function existingProject(name: string): Promise<string> {
    const dir = projectDir(name);
    if (!(await isDir(dir))) throw new StorageError("not-found", `No project ${JSON.stringify(name)}`);
    return dir;
  }

  /** Reads and checks a JSON file; undefined when it doesn't exist. */
  async function readJson<S extends z.ZodType>(path: string, schema: S): Promise<z.output<S> | undefined> {
    let text: string;
    try {
      text = await readFile(path, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      throw new StorageError("invalid", `${path} is not valid JSON`);
    }
    return parse(schema, json, path);
  }

  function parse<S extends z.ZodType>(schema: S, value: unknown, what: string): z.output<S> {
    const result = schema.safeParse(value);
    if (!result.success) throw new StorageError("invalid", `${what} has wrong values: ${result.error.message}`);
    return result.data;
  }

  /** Checks, then writes through a temporary file, so a crash never leaves half a file. */
  async function writeJson<S extends z.ZodType>(path: string, schema: S, value: unknown): Promise<void> {
    const checked = parse(schema, value, path);
    const temp = `${path}.${randomUUID()}.tmp`;
    await writeFile(temp, `${JSON.stringify(checked, null, 2)}\n`);
    await rename(temp, path);
  }

  /** Latest change to the folder or a file directly in it. */
  async function modifiedAt(dir: string): Promise<number> {
    let latest = (await stat(dir)).mtimeMs;
    for (const entry of await readdir(dir)) {
      latest = Math.max(latest, (await stat(join(dir, entry))).mtimeMs);
    }
    return latest;
  }

  async function listProjects(): Promise<string[]> {
    await mkdir(root, { recursive: true });
    const entries = await readdir(root, { withFileTypes: true });
    const projects = await Promise.all(
      entries
        .filter((e) => e.isDirectory() && !e.name.startsWith("."))
        .map(async (e) => ({ name: e.name, modified: await modifiedAt(join(root, e.name)) })),
    );
    return projects.sort((a, b) => b.modified - a.modified || a.name.localeCompare(b.name)).map((p) => p.name);
  }

  async function createProject(settings: Settings): Promise<NameResult> {
    const rule = checkProjectName(settings.name, await listProjects());
    if (rule) return { ok: false, rule };
    const name = settings.name.trim();
    const dir = projectDir(name);
    const checked = parse(settingsSchema, { ...settings, name }, SETTINGS_FILE);
    await mkdir(dir);
    for (const folder of PROJECT_FOLDERS) await mkdir(join(dir, folder));
    await writeJson(join(dir, SETTINGS_FILE), settingsSchema, checked);
    return { ok: true, name };
  }

  async function renameProject(from: string, to: string): Promise<NameResult> {
    const dir = await existingProject(from);
    const rule = checkProjectName(to, await listProjects(), from);
    if (rule) return { ok: false, rule };
    const name = to.trim();
    if (name !== from) await rename(dir, projectDir(name));
    await writeSettings(name, { ...(await readSettings(name)), name });
    return { ok: true, name };
  }

  async function deleteProject(name: string): Promise<void> {
    await rm(await existingProject(name), { recursive: true });
  }

  async function readSettings(name: string): Promise<Settings> {
    const path = join(await existingProject(name), SETTINGS_FILE);
    const settings = await readJson(path, settingsSchema);
    if (!settings) throw new StorageError("not-found", `${path} is missing`);
    return settings;
  }

  async function writeSettings(name: string, settings: Settings): Promise<void> {
    await writeJson(join(await existingProject(name), SETTINGS_FILE), settingsSchema, settings);
  }

  /** The saved layout, or null when the project has none yet. */
  async function readLayout(name: string): Promise<Layout | null> {
    const layout = await readJson(join(await existingProject(name), LAYOUT_FILE), layoutSchema);
    return layout ? { system: layout.system, frames: layout.frames, data: layout.data } : null;
  }

  async function writeLayout(name: string, layout: Layout): Promise<void> {
    await writeJson(join(await existingProject(name), LAYOUT_FILE), layoutSchema, layout);
  }

  /** The shared presets; `presets.json` is created with the two puzzle presets when missing (M9). */
  async function readPresets(): Promise<Preset[]> {
    const path = join(root, PRESETS_FILE);
    const presets = await readJson(path, presetsSchema);
    if (presets) return presets;
    await writePresets(DEFAULT_PRESETS);
    return DEFAULT_PRESETS.map((p) => ({ ...p }));
  }

  async function writePresets(presets: Preset[]): Promise<void> {
    await mkdir(root, { recursive: true });
    await writeJson(join(root, PRESETS_FILE), presetsSchema, presets);
  }

  /** Saves a new shared preset (M10); returns the new list, or which name rule failed. */
  async function addPreset(preset: Preset): Promise<PresetResult> {
    const result = withPreset(await readPresets(), preset);
    if (result.ok) await writePresets(result.presets);
    return result;
  }

  /** Deletes the preset called `name`, default ones included (M11); returns the new list. */
  async function deletePreset(name: string): Promise<Preset[]> {
    const presets = removePreset(await readPresets(), name);
    await writePresets(presets);
    return presets;
  }

  return {
    listProjects,
    createProject,
    renameProject,
    deleteProject,
    readSettings,
    writeSettings,
    readLayout,
    writeLayout,
    readPresets,
    writePresets,
    addPreset,
    deletePreset,
  };
}
