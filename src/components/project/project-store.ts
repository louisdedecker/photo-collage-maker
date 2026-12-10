/**
 * Client state of the project screen (Zustand), one store per open project. For now: the photo
 * import (progress, last answer, duplicate questions, spec M15–M24) and the "Saved" status (M46).
 */
import { createStore } from "zustand/vanilla";
import type { ImportResult } from "@/lib/import";
import type { PickedFile } from "@/lib/import/drop";
import { storedName } from "@/lib/import/plan";
import { uploadDrop } from "@/lib/import/upload";

export type Upload = typeof uploadDrop;

/** `total` is null until the server has planned the drop. */
export type ImportProgress = { done: number; total: number | null };

export type SaveStatus = "idle" | "saving" | "saved";

/** A file whose stored name is already in the project (M23): `name` is the stored name. */
export type Duplicate = { name: string; file: PickedFile };

export type DuplicateChoice = "overwrite" | "ignore";

export type ProjectState = {
  project: string;
  /** The running import, or null. */
  importing: ImportProgress | null;
  /** The answer to the last import, for its messages (skipped files, limit). */
  lastImport: ImportResult | null;
  importFailed: boolean;
  save: SaveStatus;
  /** Duplicates of the last drop still to ask about, first one first (M23). */
  duplicates: Duplicate[];
  /** Duplicates answered with Overwrite, sent again once every question is answered. */
  toOverwrite: Duplicate[];
  /** Bumped each time a photo is overwritten, so its thumbnail is loaded again. */
  thumbnailVersions: Record<string, number>;
  /** Imports one drop; returns the answer, or null when nothing was sent or the import failed. */
  importFiles: (files: readonly PickedFile[]) => Promise<ImportResult | null>;
  /**
   * Answers the first duplicate question. After the last one, the files to overwrite are sent again
   * in one request; returns its answer, or null when nothing was sent or it failed.
   */
  answerDuplicate: (choice: DuplicateChoice) => Promise<ImportResult | null>;
};

export type ProjectStore = ReturnType<typeof createProjectStore>;

const key = (name: string) => name.toLowerCase();

/** The dropped file behind each duplicate: the first file of the drop with that stored name (M23b). */
function findDuplicates(files: readonly PickedFile[], duplicates: readonly { name: string }[]): Duplicate[] {
  return duplicates.flatMap(({ name }) => {
    const file = files.find((f) => {
      const stored = storedName(f.path);
      return stored !== null && key(stored.name) === key(name);
    });
    return file ? [{ name, file }] : [];
  });
}

export function createProjectStore(project: string, deps: { upload: Upload } = { upload: uploadDrop }) {
  return createStore<ProjectState>()((set, get) => {
    /** Sends files to the import route, with progress and the save status. */
    async function send(files: readonly PickedFile[], overwrite?: readonly string[]) {
      const before = get().save;
      set({ importing: { done: 0, total: null }, importFailed: false, save: "saving" });
      try {
        const result = await deps.upload(project, files, {
          overwrite,
          onProgress: (done, total) => set({ importing: { done, total } }),
        });
        const stored = result.ok && result.imported.length > 0;
        set({ importing: null, save: stored ? "saved" : before });
        return result;
      } catch {
        set({ importing: null, importFailed: true, save: before });
        return null;
      }
    }

    return {
      project,
      importing: null,
      lastImport: null,
      importFailed: false,
      save: "idle",
      duplicates: [],
      toOverwrite: [],
      thumbnailVersions: {},

      async importFiles(files) {
        if (files.length === 0 || get().importing || get().duplicates.length > 0) return null;
        set({ lastImport: null });
        const result = await send(files);
        set({
          lastImport: result,
          duplicates: result?.ok ? findDuplicates(files, result.duplicates) : [],
          toOverwrite: [],
        });
        return result;
      },

      async answerDuplicate(choice) {
        const [first, ...rest] = get().duplicates;
        if (!first || get().importing) return null;
        const toOverwrite = choice === "overwrite" ? [...get().toOverwrite, first] : get().toOverwrite;
        set({ duplicates: rest, toOverwrite });
        if (rest.length > 0 || toOverwrite.length === 0) return null;

        set({ toOverwrite: [] });
        const result = await send(
          toOverwrite.map((d) => d.file),
          toOverwrite.map((d) => d.name),
        );
        if (!result?.ok) return result;
        const { lastImport, thumbnailVersions } = get();
        const versions = { ...thumbnailVersions };
        for (const name of result.imported) versions[name] = (versions[name] ?? 0) + 1;
        // Keep the first answer's messages (skipped files); count the overwritten photos as imported.
        const merged: ImportResult = lastImport?.ok
          ? {
              ok: true,
              imported: [...lastImport.imported, ...result.imported],
              duplicates: [],
              skipped: lastImport.skipped + result.skipped,
            }
          : result;
        set({ lastImport: merged, thumbnailVersions: versions });
        return result;
      },
    };
  });
}
