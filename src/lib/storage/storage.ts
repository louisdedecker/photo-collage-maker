/**
 * File storage rooted at one folder (spec §2 Files, not a database; §5 Data):
 * one sub-folder per project, plus the shared `presets.json`.
 */
import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, stat, statfs, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve } from "node:path";
import type { z } from "zod";
import type { Layout, Photo } from "@/lib/layout";
import { checkProjectName, FORBIDDEN_NAME_CHARS, isPlainFileName, PRESETS_FILE, type NameRule } from "./names";
import { addPreset as withPreset, DEFAULT_PRESET, DEFAULT_PRESETS, removePreset, restoreDefaultPresets as withDefaults, type PresetResult } from "./presets";
import {
  layoutFileSchema,
  presetsSchema,
  sessionFileSchema,
  settingsSchema,
  type LayoutFile,
  type Preset,
  type SessionFile,
  type Settings,
} from "./schemas";

/**
 * `not-found`: no such project or file, or a name that isn't plain or would leave the projects
 * folder (M74: answered like a missing file). `invalid`: a file or value that doesn't match its shape.
 */
export type StorageErrorKind = "not-found" | "invalid";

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

export { DEFAULT_PRESET, DEFAULT_PRESETS };

/** The project sub-folders, created empty with a new project (M2). */
export const PROJECT_FOLDERS = ["sources", "thumbnails", "exports"] as const;

const SETTINGS_FILE = "settings.json";
const LAYOUT_FILE = "layout.json";
const SESSION_FILE = "session.json";

/** A photo ready to store (M21): the original, its thumbnail, and its real size after EXIF orientation. */
export type PhotoFiles = { name: string; source: Uint8Array; thumbnail: Uint8Array; width: number; height: number };

export type Storage = ReturnType<typeof createStorage>;

export function createStorage(root: string) {
  /** `parts` joined under the projects folder; `not-found` when the result would land outside it (M74). */
  function inside(...parts: string[]): string {
    const path = resolve(/*turbopackIgnore: true*/ root, ...parts);
    const rel = relative(resolve(root), path);
    if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) {
      throw new StorageError("not-found", `Outside the projects folder: ${JSON.stringify(parts.join("/"))}`);
    }
    return path;
  }

  function projectDir(name: string): string {
    if (name === "" || name.startsWith(".") || name.includes("\0") || FORBIDDEN_NAME_CHARS.some((c) => name.includes(c))) {
      throw new StorageError("not-found", `Not a project name: ${JSON.stringify(name)}`);
    }
    return inside(name);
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

  /** Answers undefined when `path` doesn't exist (any more). */
  async function unlessGone<T>(work: () => Promise<T>): Promise<T | undefined> {
    try {
      return await work();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw error;
    }
  }

  /**
   * Latest change to the folder or a file directly in it; undefined when the folder is deleted
   * meanwhile (hosted mode: a session's cleanup or [Delete now], M87, M89). A file deleted meanwhile
   * is left out.
   */
  async function modifiedAt(dir: string): Promise<number | undefined> {
    const own = await unlessGone(() => stat(dir));
    const entries = own && (await unlessGone(() => readdir(dir)));
    if (!own || !entries) return undefined;
    let latest = own.mtimeMs;
    for (const entry of entries) {
      latest = Math.max(latest, (await unlessGone(() => stat(join(dir, entry))))?.mtimeMs ?? latest);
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
    return projects
      .flatMap((p) => (p.modified === undefined ? [] : [{ name: p.name, modified: p.modified }]))
      .sort((a, b) => b.modified - a.modified || a.name.localeCompare(b.name))
      .map((p) => p.name);
  }

  /**
   * Creates a project (M2). With `session` (hosted mode, M86), its `session.json` is written first,
   * right after the folder, so a project folder of a session never lives long without it.
   */
  async function createProject(settings: Settings, options: { session?: SessionFile } = {}): Promise<NameResult> {
    const rule = checkProjectName(settings.name, await listProjects());
    if (rule) return { ok: false, rule };
    const name = settings.name.trim();
    const dir = projectDir(name);
    const checked = parse(settingsSchema, { ...settings, name }, SETTINGS_FILE);
    const session = options.session && parse(sessionFileSchema, options.session, SESSION_FILE);
    await mkdir(dir);
    if (session) await writeJson(join(dir, SESSION_FILE), sessionFileSchema, session);
    for (const folder of PROJECT_FOLDERS) await mkdir(join(/*turbopackIgnore: true*/ dir, folder));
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

  /**
   * Deletes a project's whole folder. Files that vanish meanwhile (another delete of the same folder)
   * are fine; a file written into it meanwhile is retried, so the folder is gone in the end.
   */
  async function deleteProject(name: string): Promise<void> {
    await rm(await existingProject(name), { recursive: true, force: true, maxRetries: 3 });
  }

  /**
   * A session's `session.json` (hosted mode, M86); undefined when the folder or the file is missing,
   * or the name isn't a plain project name. `invalid` when the file has wrong values.
   */
  async function readSession(name: string): Promise<SessionFile | undefined> {
    let dir: string;
    try {
      dir = projectDir(name);
    } catch (error) {
      if (error instanceof StorageError && error.kind === "not-found") return undefined;
      throw error;
    }
    return readJson(join(dir, SESSION_FILE), sessionFileSchema);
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

  async function readLayoutFile(dir: string): Promise<LayoutFile> {
    return (await readJson(join(dir, LAYOUT_FILE), layoutFileSchema)) ?? { photos: {} };
  }

  /** The saved layout, or null when the project has none yet. */
  async function readLayout(name: string): Promise<Layout | null> {
    const file = await readLayoutFile(await existingProject(name));
    if (!file.system || !file.frames) return null;
    return { system: file.system, frames: file.frames, data: file.data };
  }

  /** Saves the layout (null: no layout, an empty collage); the photo list in `layout.json` is kept. */
  async function writeLayout(name: string, layout: Layout | null): Promise<void> {
    const dir = await existingProject(name);
    const { photos } = await readLayoutFile(dir);
    await writeJson(join(dir, LAYOUT_FILE), layoutFileSchema, {
      photos,
      ...(layout && { system: layout.system, frames: layout.frames, data: layout.data }),
    });
  }

  /** The imported photos with their real size after EXIF orientation, in import order. */
  async function readPhotos(name: string): Promise<Photo[]> {
    const { photos } = await readLayoutFile(await existingProject(name));
    return Object.entries(photos).map(([id, size]) => ({ id, width: size.width, height: size.height }));
  }

  /**
   * `folder` inside the project folder `dir`, created when missing. Never creates `dir` itself: a
   * project deleted meanwhile (hosted mode: cleanup or [Delete now] during an import or export, §6)
   * is `not-found`, and nothing is written back.
   */
  async function subfolder(dir: string, folder: string): Promise<string> {
    const path = join(/*turbopackIgnore: true*/ dir, folder);
    try {
      await mkdir(path);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === "ENOENT") throw new StorageError("not-found", `The project folder ${dir} is gone`);
      if (code !== "EEXIST") throw error;
    }
    return path;
  }

  /** A photo or export file name, checked plain (M74); `not-found` otherwise. */
  function fileName(name: string): string {
    if (!isPlainFileName(name)) throw new StorageError("not-found", `Not a plain file name: ${JSON.stringify(name)}`);
    return name;
  }

  /**
   * Stores a photo (M21): the original in `sources/`, the thumbnail in `thumbnails/`, both under
   * the photo's name, and its size in `layout.json`. A photo with the same name is replaced.
   */
  async function savePhoto(name: string, photo: PhotoFiles): Promise<void> {
    const file = fileName(photo.name);
    const dir = await existingProject(name);
    for (const [folder, bytes] of [
      ["sources", photo.source],
      ["thumbnails", photo.thumbnail],
    ] as const) {
      await writeFile(join(/*turbopackIgnore: true*/ await subfolder(dir, folder), file), bytes);
    }
    const layout = await readLayoutFile(dir);
    const photos = { ...layout.photos, [file]: { width: photo.width, height: photo.height } };
    await writeJson(join(dir, LAYOUT_FILE), layoutFileSchema, { ...layout, photos });
  }

  /**
   * Deletes a photo (M28): its original and thumbnail, its entry in `layout.json`, and saves
   * `layout` (the layout without it; null = none) in the same write. `not-found` when the project
   * has no such photo. Files already gone are fine.
   */
  async function deletePhoto(name: string, photo: string, layout: Layout | null): Promise<void> {
    const file = fileName(photo);
    const dir = await existingProject(name);
    const { photos } = await readLayoutFile(dir);
    if (!Object.hasOwn(photos, file)) {
      throw new StorageError("not-found", `No photo ${JSON.stringify(photo)} in ${JSON.stringify(name)}`);
    }
    const rest = Object.fromEntries(Object.entries(photos).filter(([id]) => id !== file));
    await writeJson(join(dir, LAYOUT_FILE), layoutFileSchema, {
      photos: rest,
      ...(layout && { system: layout.system, frames: layout.frames, data: layout.data }),
    });
    for (const folder of ["sources", "thumbnails"]) {
      await rm(join(/*turbopackIgnore: true*/ dir, folder, file), { force: true });
    }
  }

  /**
   * A file of `folder` (M74): its name must be plain and its path inside the projects folder;
   * `not-found` otherwise, or when it isn't a file there.
   */
  async function readFolderFile(name: string, folder: (typeof PROJECT_FOLDERS)[number], file: string): Promise<Uint8Array> {
    const plain = fileName(file);
    const path = inside(name, folder, plain);
    const missing = () => new StorageError("not-found", `No ${folder} file ${JSON.stringify(file)} in ${JSON.stringify(name)}`);
    try {
      if (!(await stat(path)).isFile()) throw missing();
      return await readFile(path);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") throw missing();
      throw error;
    }
  }

  /** A photo's file in `folder`, only for a photo in the project's photo list (M74). */
  async function readPhotoFile(name: string, folder: "sources" | "thumbnails", photo: string): Promise<Uint8Array> {
    const file = fileName(photo);
    const { photos } = await readLayoutFile(await existingProject(name));
    if (!Object.hasOwn(photos, file)) {
      throw new StorageError("not-found", `No photo ${JSON.stringify(photo)} in ${JSON.stringify(name)}`);
    }
    return readFolderFile(name, folder, file);
  }

  /** A photo's thumbnail (M26); `not-found` when the project, the photo or the thumbnail doesn't exist. */
  async function readThumbnail(name: string, photo: string): Promise<Uint8Array> {
    return readPhotoFile(name, "thumbnails", photo);
  }

  /** A photo's original, as imported (M47, §2 Originals untouched); `not-found` when it doesn't exist. */
  async function readSource(name: string, photo: string): Promise<Uint8Array> {
    return readPhotoFile(name, "sources", photo);
  }

  /**
   * Saves an exported collage in `exports/` under `file` (M49). Earlier exports are kept: when the
   * name is taken (two exports in the same minute), `_2`, `_3`, … goes before the extension.
   * Returns the file name written.
   */
  async function saveExport(name: string, file: string, bytes: Uint8Array): Promise<string> {
    fileName(file);
    const dir = await subfolder(await existingProject(name), "exports");
    const dot = file.lastIndexOf(".");
    const [base, ext] = dot > 0 ? [file.slice(0, dot), file.slice(dot)] : [file, ""];
    for (let n = 1; ; n++) {
      const candidate = n === 1 ? file : `${base}_${n}${ext}`;
      try {
        await writeFile(join(/*turbopackIgnore: true*/ dir, candidate), bytes, { flag: "wx" });
        return candidate;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      }
    }
  }

  /**
   * Deletes every file in `exports/` but `keep` (hosted mode, M94: a new export replaces the previous
   * one). Nothing when `exports/` is missing.
   */
  async function deleteExportsExcept(name: string, keep: string): Promise<void> {
    fileName(keep);
    const dir = join(/*turbopackIgnore: true*/ await existingProject(name), "exports");
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
      throw error;
    }
    for (const entry of entries) {
      if (entry.isFile() && entry.name !== keep) await rm(join(/*turbopackIgnore: true*/ dir, entry.name), { force: true });
    }
  }

  /** An exported collage's bytes, for the download (M50); `not-found` when it doesn't exist. */
  async function readExport(name: string, file: string): Promise<Uint8Array> {
    fileName(file);
    await existingProject(name);
    return readFolderFile(name, "exports", file);
  }

  /**
   * The last export's file name (M51): the most recently modified file in `exports/`; on the same
   * time, the later name (`_10` after `_2`). Null when there is none yet.
   */
  async function lastExport(name: string): Promise<string | null> {
    const dir = join(/*turbopackIgnore: true*/ await existingProject(name), "exports");
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
    const files = entries.filter((e) => e.isFile() && !e.name.startsWith("."));
    const dated = await Promise.all(
      files.map(async (e) => ({ file: e.name, time: (await stat(join(/*turbopackIgnore: true*/ dir, e.name))).mtimeMs })),
    );
    dated.sort((a, b) => b.time - a.time || b.file.localeCompare(a.file, "en", { numeric: true }));
    return dated[0]?.file ?? null;
  }

  /** Free bytes on the disk holding the projects folder, for this process's user (M75). */
  async function freeSpace(): Promise<number> {
    await mkdir(root, { recursive: true });
    const { bavail, bsize } = await statfs(root);
    return bavail * bsize;
  }

  /** Bytes of each plain file directly in `dir`, by name; none when `dir` is missing. */
  async function fileSizes(dir: string): Promise<Record<string, number>> {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
      throw error;
    }
    const sized = await Promise.all(
      entries.filter((e) => e.isFile()).map(async (e) => [e.name, (await stat(join(/*turbopackIgnore: true*/ dir, e.name))).size] as const),
    );
    return Object.fromEntries(sized);
  }

  /**
   * What a project takes on disk against its storage limit (M76): `bytes` in `sources/` and
   * `exports/` (thumbnails and the JSON files don't count), and each original's size in `photos`,
   * so an overwrite counts by the difference. `not-found` for an unknown project.
   */
  async function projectSize(name: string): Promise<{ bytes: number; photos: Record<string, number> }> {
    const dir = await existingProject(name);
    const [photos, exports] = await Promise.all([
      fileSizes(join(/*turbopackIgnore: true*/ dir, "sources")),
      fileSizes(join(/*turbopackIgnore: true*/ dir, "exports")),
    ]);
    const sum = (sizes: Record<string, number>) => Object.values(sizes).reduce((a, b) => a + b, 0);
    return { bytes: sum(photos) + sum(exports), photos };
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

  /** Adds back the missing default presets, never a duplicate (M11b); returns the new list. */
  async function restoreDefaultPresets(): Promise<Preset[]> {
    const presets = withDefaults(await readPresets());
    await writePresets(presets);
    return presets;
  }

  return {
    listProjects,
    createProject,
    renameProject,
    deleteProject,
    readSession,
    readSettings,
    writeSettings,
    readLayout,
    writeLayout,
    readPhotos,
    savePhoto,
    deletePhoto,
    readThumbnail,
    readSource,
    saveExport,
    deleteExportsExcept,
    readExport,
    lastExport,
    freeSpace,
    projectSize,
    readPresets,
    writePresets,
    addPreset,
    deletePreset,
    restoreDefaultPresets,
  };
}
