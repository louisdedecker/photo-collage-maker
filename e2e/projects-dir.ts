import { mkdir, readdir, rm, utimes, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

/** The dev server for the tests reads and writes projects here, never in the real `PROJECTS_DIR`. */
export const E2E_PROJECTS_DIR = ".e2e-projects";

const root = resolve(__dirname, "..", E2E_PROJECTS_DIR);

export function projectPath(name: string): string {
  return join(root, name);
}

/** Empties the test projects folder. */
export async function resetProjects(): Promise<void> {
  await rm(root, { recursive: true, force: true });
  await mkdir(root, { recursive: true });
}

/** Writes a project folder by hand, modified `secondsAgo` seconds ago (sets the list order). */
export async function addProject(name: string, secondsAgo = 0): Promise<void> {
  const dir = projectPath(name);
  await mkdir(dir, { recursive: true });
  const settings = { name, width: 64, height: 48, unit: "cm", dpi: 300 };
  await writeFile(join(dir, "settings.json"), JSON.stringify(settings));
  const time = Date.now() / 1000 - secondsAgo;
  for (const entry of await readdir(dir)) await utimes(join(dir, entry), time, time);
  await utimes(dir, time, time);
}

/** The project folders (files such as `presets.json` left out), sorted. */
export async function listProjectFolders(): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true });
  return entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();
}
