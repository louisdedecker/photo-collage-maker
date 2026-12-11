import { mkdir, readdir, rm, utimes, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";

/** The dev server for the tests reads and writes projects here, never in the real `PROJECTS_DIR`. */
export const E2E_PROJECTS_DIR = ".e2e-projects";
/** The hosted mode's dev server keeps its sessions here (`e2e/hosted.spec.ts`). */
export const E2E_SESSIONS_DIR = ".e2e-sessions";
/** The hosted mode's dev server shows this contact address (`CONTACT_EMAIL`, M98). */
export const HOSTED_CONTACT_EMAIL = "privacy@example.com";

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

const sessionsRoot = resolve(__dirname, "..", E2E_SESSIONS_DIR);

/** Empties the hosted mode's sessions folder. */
export async function resetSessions(): Promise<void> {
  await rm(sessionsRoot, { recursive: true, force: true });
  await mkdir(sessionsRoot, { recursive: true });
}

/** The session folders, sorted. */
export async function listSessionFolders(): Promise<string[]> {
  const entries = await readdir(sessionsRoot, { withFileTypes: true });
  return entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();
}

/** Every entry of the sessions folder, files included, sorted. */
export async function listSessionsEntries(): Promise<string[]> {
  return (await readdir(sessionsRoot)).sort();
}

/** Rewrites a session's `session.json` as if it was started at `createdAt`. */
export async function setSessionCreatedAt(id: string, createdAt: Date): Promise<void> {
  await writeFile(join(sessionsRoot, id, "session.json"), JSON.stringify({ createdAt: createdAt.toISOString() }));
}

/** The local E2E server's `REPOSITORY_URL`, linked in the footer. */
export const E2E_REPOSITORY_URL = "https://github.com/louisdedecker/photo-collage-maker";
