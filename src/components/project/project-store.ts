/**
 * Client state of the project screen (Zustand), one store per open project: the photo import
 * (progress, last answer, duplicate questions, spec M15–M24), the offer to arrange and Rearrange
 * (M29–M31), the one-step undo of Rearrange (M45), and the "Saved" status (M46). The layout itself
 * comes from the server (page props); the store only keeps the one from before the last Rearrange,
 * in memory, so closing or reloading the project drops it.
 */
import { createStore } from "zustand/vanilla";
import type { ImportResult } from "@/lib/import";
import type { PickedFile } from "@/lib/import/drop";
import { storedName } from "@/lib/import/plan";
import { uploadDrop } from "@/lib/import/upload";
import type { Layout } from "@/lib/layout";
import { rearrangeProject, undoRearrangeProject, type Rearranged } from "@/app/actions/arrange";

export type Upload = typeof uploadDrop;

/** Builds and saves a new layout for every photo; null when there was nothing to arrange. */
export type Rearrange = (project: string) => Promise<Rearranged | null>;

/** Saves `layout` back; false when the server refused it (it no longer fits the photos). */
export type UndoRearrange = (project: string, layout: Layout) => Promise<boolean>;

export type ProjectStoreDeps = { upload: Upload; rearrange: Rearrange; undo: UndoRearrange };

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
  /**
   * Stored names of the photos imported since the last answer to the offer to arrange (M29). The
   * dialog asks only when the project has no layout, once these are in the photo list.
   */
  arrangeOffer: string[] | null;
  /** [Later] (M30), or the dialog closed: no more offer until the next import. */
  dismissArrangeOffer: () => void;
  /** True while a Rearrange runs. */
  rearranging: boolean;
  rearrangeFailed: boolean;
  /** Rearrange (M31) or [Arrange] (M29): a new layout for every photo, saved; true when one was saved. */
  rearrange: () => Promise<boolean>;
  /** The layout from before the last Rearrange (M45), or null: nothing to undo. */
  undoLayout: Layout | null;
  /** [Undo rearrange] shows only while this is true. */
  canUndoRearrange: boolean;
  undoFailed: boolean;
  /** Restores and saves the layout from before the last Rearrange; one step, no redo. True when saved. */
  undoRearrange: () => Promise<boolean>;
  /** Any other change to the project (swap, crop, import, removal, settings) ends the undo (M45). */
  clearUndo: () => void;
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

const DEFAULT_DEPS: ProjectStoreDeps = { upload: uploadDrop, rearrange: rearrangeProject, undo: undoRearrangeProject };

const NO_UNDO = { undoLayout: null, canUndoRearrange: false } as const;

export function createProjectStore(project: string, overrides: Partial<ProjectStoreDeps> = {}) {
  const deps = { ...DEFAULT_DEPS, ...overrides };
  return createStore<ProjectState>()((set, get) => {
    /** Adds stored photos to the offer to arrange (M29). */
    function offer(result: ImportResult | null) {
      if (!result?.ok || result.imported.length === 0) return;
      set({ arrangeOffer: [...(get().arrangeOffer ?? []), ...result.imported] });
    }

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
        set({ importing: null, save: stored ? "saved" : before, ...(stored ? NO_UNDO : {}) });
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
      arrangeOffer: null,
      rearranging: false,
      rearrangeFailed: false,
      ...NO_UNDO,
      undoFailed: false,

      async importFiles(files) {
        if (files.length === 0 || get().importing || get().duplicates.length > 0) return null;
        set({ lastImport: null });
        const result = await send(files);
        set({
          lastImport: result,
          duplicates: result?.ok ? findDuplicates(files, result.duplicates) : [],
          toOverwrite: [],
        });
        offer(result);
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
        offer(result);
        return result;
      },

      dismissArrangeOffer() {
        set({ arrangeOffer: null });
      },

      async rearrange() {
        if (get().rearranging) return false;
        const before = get().save;
        set({ rearranging: true, rearrangeFailed: false, arrangeOffer: null, save: "saving" });
        try {
          const result = await deps.rearrange(project);
          if (!result) {
            set({ rearranging: false, save: before });
            return false;
          }
          const undoLayout = result.previous;
          set({ rearranging: false, save: "saved", undoLayout, canUndoRearrange: undoLayout !== null, undoFailed: false });
          return true;
        } catch {
          set({ rearranging: false, rearrangeFailed: true, save: before });
          return false;
        }
      },

      async undoRearrange() {
        const { undoLayout, canUndoRearrange, rearranging, importing } = get();
        if (!undoLayout || !canUndoRearrange || rearranging || importing) return false;
        const before = get().save;
        // Hidden at once: a second click or Cmd+Z can't send it twice.
        set({ canUndoRearrange: false, undoFailed: false, save: "saving" });
        try {
          const restored = await deps.undo(project, undoLayout);
          set({ ...NO_UNDO, save: restored ? "saved" : before });
          return restored;
        } catch {
          // Still undoable, unless another change came in meanwhile.
          set({ canUndoRearrange: get().undoLayout !== null, undoFailed: true, save: before });
          return false;
        }
      },

      clearUndo() {
        set(NO_UNDO);
      },
    };
  });
}
