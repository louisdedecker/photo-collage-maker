/**
 * Client state of the project screen (Zustand), one store per open project. For now: the photo
 * import (progress, last answer, spec M15–M24) and the "Saved" status (M46).
 */
import { createStore } from "zustand/vanilla";
import type { ImportResult } from "@/lib/import";
import type { PickedFile } from "@/lib/import/drop";
import { uploadDrop } from "@/lib/import/upload";

export type Upload = typeof uploadDrop;

/** `total` is null until the server has planned the drop. */
export type ImportProgress = { done: number; total: number | null };

export type SaveStatus = "idle" | "saving" | "saved";

export type ProjectState = {
  project: string;
  /** The running import, or null. */
  importing: ImportProgress | null;
  /** The answer to the last import, for its messages (skipped files, limit). */
  lastImport: ImportResult | null;
  importFailed: boolean;
  save: SaveStatus;
  /** Imports one drop; returns the answer, or null when nothing was sent or the import failed. */
  importFiles: (files: readonly PickedFile[]) => Promise<ImportResult | null>;
};

export type ProjectStore = ReturnType<typeof createProjectStore>;

export function createProjectStore(project: string, deps: { upload: Upload } = { upload: uploadDrop }) {
  return createStore<ProjectState>()((set, get) => ({
    project,
    importing: null,
    lastImport: null,
    importFailed: false,
    save: "idle",

    async importFiles(files) {
      if (files.length === 0 || get().importing) return null;
      const before = get().save;
      set({ importing: { done: 0, total: null }, lastImport: null, importFailed: false, save: "saving" });
      try {
        const result = await deps.upload(project, files, {
          onProgress: (done, total) => set({ importing: { done, total } }),
        });
        const stored = result.ok && result.imported.length > 0;
        set({ importing: null, lastImport: result, save: stored ? "saved" : before });
        return result;
      } catch {
        set({ importing: null, importFailed: true, save: before });
        return null;
      }
    },
  }));
}
