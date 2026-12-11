/**
 * Client state of the project screen (Zustand), one store per open project: the photo import
 * (progress, last answer, duplicate questions, spec M15–M24), the offer to arrange or add the new
 * photos and Rearrange (M29–M31, M38), adding library photos to the collage and taking one out
 * (M62–M64), the selection in the left pane (M65), the one-step undo of Rearrange (M45), the
 * hovered photo and its deletion (M27, M28),
 * swapping two photos in the collage (M36), crop mode (M40, M41), settings changes and their ratio
 * question (M13, M14), the "Saved" status (M46) and the export (M50, M51). The layout itself
 * comes from the server (page props); the store only keeps the one from before the last Rearrange,
 * in memory, so closing or reloading the project drops it.
 */
import { createStore } from "zustand/vanilla";
import { track } from "@/lib/analytics";
import type { ImportResult } from "@/lib/import";
import type { PickedFile } from "@/lib/import/drop";
import { hasHeic } from "@/lib/import/filter";
import { storedName } from "@/lib/import/plan";
import { DropTooBig, uploadDrop } from "@/lib/import/upload";
import { ExportDiskFull, ExportProjectFull, requestExport } from "@/lib/export/request";
import type { Layout, LayoutSystemId } from "@/lib/layout";
import { rearrangeProject, undoRearrangeProject, type Rearranged } from "@/app/actions/arrange";
import { addToCollage, cropPhoto, removeFromCollage, removePhoto, swapPhotos } from "@/app/actions/photos";
import { saveSettings } from "@/app/actions/settings";
import type { SettingsChange } from "@/lib/arrange";
import type { Settings } from "@/lib/storage";
import type { NameRule } from "@/lib/storage/names";
import type { TileImage } from "./collage";
import { cropOf } from "./crop-image";
import { NO_SELECTION, select, type SelectMode } from "./selection";

export type Upload = typeof uploadDrop;

/** Builds and saves a new layout for the photos in the collage; null when the collage is empty. */
export type Rearrange = (project: string) => Promise<Rearranged | null>;

/** Saves `layout` back (and `layoutSystem`, M58); false when the server refused it (it no longer fits the collage). */
export type UndoRearrange = (project: string, layout: Layout, layoutSystem?: LayoutSystemId) => Promise<boolean>;

/** Adds library photos to the collage (M29, M38, M63–M65); false when none could be added. */
export type AddToCollage = (project: string, photos: readonly string[]) => Promise<boolean>;

/** Takes a photo out of the collage, files kept (M62); false when it wasn't in it. */
export type RemoveFromCollage = (project: string, photo: string) => Promise<boolean>;

/** Deletes a photo and takes it out of the layout (M28); throws when it fails. */
export type RemovePhoto = (project: string, photo: string) => Promise<void>;

/** Swaps two photos of the layout with a local rebuild (M36); false when nothing was swapped. */
export type SwapPhotos = (project: string, a: string, b: string) => Promise<boolean>;

/** Saves a photo's crop position (M41); false when nothing was saved. */
export type CropPhoto = (project: string, photo: string, cropX: number, cropY: number) => Promise<boolean>;

/** Saves the project's settings (M13); `ratio`: a layout exists and the canvas shape changes, nothing saved (M14). */
/** Exports the collage on the server (M47–M50); answers the file name written. Throws when it fails. */
/** `on.onWaiting`: another export runs on the server (M72); `on.onStarted`: this one is drawn now. */
export type ExportCollage = (project: string, on: { onWaiting: () => void; onStarted: () => void }) => Promise<string>;

export type SaveSettings = (project: string, settings: Settings, options: { rearrange: boolean }) => Promise<SettingsChange>;

/**
 * How a settings change ended: `saved` (under `name`), `bad-name` (a name rule, M3), `cancelled`
 * ([Cancel] in the ratio question, M14) or `failed`. Nothing is saved unless `saved`.
 */
export type SettingsOutcome =
  | { status: "saved"; name: string }
  | { status: "bad-name"; rule: NameRule }
  | { status: "cancelled" }
  | { status: "failed" };

/** The answer to a settings question (M14, M58). */
export type QuestionChoice = "rearrange" | "cancel";

/** A settings change that asks [Rearrange] [Cancel] first: a new canvas shape (M14), or a new layout system (M58). */
export type SettingsQuestion = { kind: "ratio" } | { kind: "system"; system: LayoutSystemId };

/** The photo in crop mode and its box in its frame as shown; `active` false: crop mode ended, a save still running. */
export type Cropping = { photo: string; image: TileImage; active: boolean };

/** Sends an analytics event (M100); does nothing without the Umami script. */
export type Track = typeof track;

export type ProjectStoreDeps = {
  upload: Upload;
  rearrange: Rearrange;
  undo: UndoRearrange;
  remove: RemovePhoto;
  add: AddToCollage;
  takeOut: RemoveFromCollage;
  swap: SwapPhotos;
  crop: CropPhoto;
  settings: SaveSettings;
  exportCollage: ExportCollage;
  track: Track;
};

/** `total` is null until the server has planned the drop. */
/** `waiting`: another import runs on the server, this one waits its turn (M77). */
export type ImportProgress = { done: number; total: number | null; waiting?: true };

export type SaveStatus = "idle" | "saving" | "saved";

/** A file whose stored name is already in the project (M23): `name` is the stored name. */
export type Duplicate = { name: string; file: PickedFile };

export type DuplicateChoice = "overwrite" | "ignore";

export type ProjectState = {
  /** The project's name; it changes when the project is renamed in its Settings (M13). */
  project: string;
  /** The running import, or null. */
  importing: ImportProgress | null;
  /** The running import holds HEIC photos, converted on the server: the hosted mode warns it may be slow. */
  importHeic: boolean;
  /** The answer to the last import, for its messages (skipped files, limit). */
  lastImport: ImportResult | null;
  importFailed: boolean;
  /** The import route refused the last drop as too big to read (M71): "Drop fewer photos at a time." */
  dropTooBig: boolean;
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
   * Stored names of the photos imported since the last answer to the offer (M29, M38). The dialog
   * asks about those not in the collage, once they are in the photo list: "Arrange 40 photos
   * automatically?" with an empty collage, "Add 3 photos to the collage?" otherwise.
   */
  arrangeOffer: string[] | null;
  /** [Later] (M30), or the dialog closed: no more offer until the next import; the photos stay in the library. */
  dismissArrangeOffer: () => void;
  /** [Arrange] (M29) or [Add] (M38): the offered photos join the collage; true when saved. */
  acceptArrangeOffer: () => Promise<boolean>;
  /** True while a Rearrange runs. */
  rearranging: boolean;
  rearrangeFailed: boolean;
  /** Rearrange (M31): a new layout for the photos in the collage, saved; true when one was saved. */
  rearrange: () => Promise<boolean>;
  /** True while photos are being added to the collage. */
  adding: boolean;
  addFailed: boolean;
  /**
   * Library photos into the collage (M29, M38, M63–M65): a new layout when the collage is empty,
   * else a local rebuild; saved. Ends the undo rearrange (M45). True when saved.
   */
  addToCollage: (photos: readonly string[]) => Promise<boolean>;
  /** The photo being taken out of the collage, or null. */
  takingOut: string | null;
  takeOutFailed: boolean;
  /** × on a photo in the collage (M62): out of the collage at once, files kept, saved. Ends the undo rearrange. */
  removeFromCollage: (photo: string) => Promise<boolean>;
  /** Selected thumbnails in the left pane, in the order selected (M65). */
  selected: readonly string[];
  /** The last thumbnail clicked: where a Shift-click range starts. */
  selectionAnchor: string | null;
  /** A click (`single`), Cmd-click (`toggle`) or Shift-click (`range`) on a thumbnail; `order`: the grid's photos. */
  select: (photo: string, mode: SelectMode, order: readonly string[]) => void;
  /** Escape, or a click on empty space in the pane. */
  clearSelection: () => void;
  /** The layout from before the last Rearrange (M45), or null: nothing to undo. */
  undoLayout: Layout | null;
  /** The Layout setting from before a Rearrange from the Layout dialog (M58), put back by the undo; else null. */
  undoSystem: LayoutSystemId | null;
  /** [Undo rearrange] shows only while this is true. */
  canUndoRearrange: boolean;
  undoFailed: boolean;
  /** Restores and saves the layout from before the last Rearrange; one step, no redo. True when saved. */
  undoRearrange: () => Promise<boolean>;
  /** Any other change to the project (swap, crop, import, add, removal, settings) ends the undo (M45). */
  clearUndo: () => void;
  /** The photo whose thumbnail is hovered or focused: its frame is highlighted (M27). */
  hovered: string | null;
  hover: (photo: string | null) => void;
  /** The photo the remove confirmation asks about, or null: no question open (M28). */
  toRemove: string | null;
  /** × on a thumbnail: opens the confirmation. */
  askRemove: (photo: string) => void;
  cancelRemove: () => void;
  /** The photo being removed, or null. */
  removing: string | null;
  removeFailed: boolean;
  /** Confirmed: deletes the photo and takes it out of the layout, saved; true when done. Not undoable. */
  confirmRemove: () => Promise<boolean>;
  /** The two photos of the running swap, dragged one first, or null: the collage shows them exchanged meanwhile. */
  swapping: readonly [string, string] | null;
  swapFailed: boolean;
  /** Photo `a` dropped onto photo `b` (M36): the two swap places, saved; true when swapped. No undo. */
  swap: (a: string, b: string) => Promise<boolean>;
  /**
   * Frames glide to their new places (M36): on from a swap until another change redraws the
   * collage (Rearrange, undo, import, removal), so those land at once.
   */
  animateFrames: boolean;
  /**
   * Crop mode (M40): the photo whose whole image shows, faded outside its frame, and where it sits
   * as it is dragged; kept after crop mode ends until its last save is done, so it doesn't jump back.
   * Null: no crop mode.
   */
  cropping: Cropping | null;
  cropFailed: boolean;
  /** Double-click on a photo: crop mode, starting from its box `image`. False while another change runs. */
  startCrop: (photo: string, image: TileImage) => boolean;
  /** The photo dragged in its frame (already clamped, see `dragImage`). */
  moveCrop: (image: TileImage) => void;
  /** End of a drag: saves the shown crop (M41, M46), after any save still running; true when saved. No undo. */
  saveCrop: () => Promise<boolean>;
  /** Enter or a click outside: crop mode ends. */
  endCrop: () => void;
  /** The Settings section of the left pane is open. */
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  /** A settings change asks [Rearrange] [Cancel]: the canvas shape (M14) or the layout system (M58) changes and there is a layout. */
  settingsQuestion: SettingsQuestion | null;
  settingsFailed: boolean;
  /**
   * A settings change from the Settings section, saved at once (M13, M46); a ratio or layout system
   * change with a layout asks first (M14, M58). Any saved change ends the undo rearrange (M45); a
   * rearrange caused by a ratio change can't be undone either; one caused by a layout system change
   * can, and its undo puts the setting back too.
   */
  saveSettings: (settings: Settings) => Promise<SettingsOutcome>;
  /** [Rearrange] or [Cancel] in the settings question. */
  answerSettingsQuestion: (choice: QuestionChoice) => void;
  /** True while an export runs: [Export] shows a progress bar (M50). */
  exporting: boolean;
  /** True while the export waits for another one on the server: "Waiting for another export…" (M72). */
  exportWaiting: boolean;
  /** The file this screen's last export wrote, for "Exported …" and [Download]; null while another runs. */
  exported: string | null;
  exportFailed: boolean;
  /** The last export was refused: it would leave too little free disk space (M75). */
  exportDiskFull: boolean;
  /** The last export was refused: the project's photos and exports already take its storage limit (M76). */
  exportProjectFull: boolean;
  /**
   * [Export] (M47–M50): builds the JPG on the server; answers its file name, or null when it failed
   * or didn't start (one at a time; not while a change is still being saved, so it has every change).
   */
  exportCollage: () => Promise<string | null>;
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

const DEFAULT_DEPS: ProjectStoreDeps = {
  upload: uploadDrop,
  rearrange: rearrangeProject,
  undo: undoRearrangeProject,
  remove: removePhoto,
  add: addToCollage,
  takeOut: removeFromCollage,
  swap: swapPhotos,
  crop: cropPhoto,
  settings: saveSettings,
  exportCollage: (project, on) => requestExport(project, on),
  track,
};

/**
 * What a project's store hands to the store of the page it moves to when the project is renamed
 * (the page at the new address starts a new store): "Saved" and the open Settings section.
 */
export type Handoff = Pick<ProjectState, "save" | "settingsOpen">;

const handoffs = new Map<string, Handoff>();

/** What a renamed project handed to its store under the new name, if anything. */
export function takeHandoff(project: string): Handoff | undefined {
  return handoffs.get(project);
}

/** Once the new page is shown, the handoff is done. */
export function clearHandoff(project: string): void {
  handoffs.delete(project);
}

const NO_UNDO = { undoLayout: null, undoSystem: null, canUndoRearrange: false } as const;

const NO_SELECTION_STATE = { selected: NO_SELECTION.selected, selectionAnchor: NO_SELECTION.anchor };

/**
 * `maxPhotoMb`: limit the browser applies before uploading (M71). `settingsOpen`: the Settings
 * section starts open (hosted mode, so the visitor sees the size can be changed).
 */
export type ProjectStoreLimits = { maxPhotoMb?: number; settingsOpen?: boolean };

export function createProjectStore(
  project: string,
  overrides: Partial<ProjectStoreDeps> = {},
  limits: ProjectStoreLimits = {},
) {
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
      set({ importing: { done: 0, total: null }, importHeic: hasHeic(files, limits.maxPhotoMb), importFailed: false, dropTooBig: false, save: "saving", animateFrames: false });
      try {
        const result = await deps.upload(get().project, files, {
          overwrite,
          maxPhotoMb: limits.maxPhotoMb,
          onWaiting: () => set({ importing: { done: 0, total: null, waiting: true } }),
          onStarted: () => set({ importing: { done: 0, total: null } }),
          onProgress: (done, total) => set({ importing: { done, total } }),
        });
        const stored = result.ok && result.imported.length > 0;
        set({ importing: null, importHeic: false, save: stored ? "saved" : before, ...(stored ? NO_UNDO : {}) });
        if (stored) deps.track("photos-imported", { count: result.imported.length });
        return result;
      } catch (error) {
        const tooBig = error instanceof DropTooBig;
        set({ importing: null, importHeic: false, importFailed: !tooBig, dropTooBig: tooBig, save: before });
        return null;
      }
    }

    /** The answer to the open settings question, or null. */
    let answerSettingsQuestion: ((choice: QuestionChoice) => void) | null = null;

    /** Sends a settings change; the outcome, and the store's status after it. */
    async function sendSettings(
      settings: Settings,
      rearrange: boolean,
      before = get().save,
    ): Promise<SettingsOutcome | "ratio" | "system"> {
      set({ save: "saving", settingsFailed: false, ...(rearrange ? { rearranging: true, animateFrames: false } : {}) });
      try {
        const result = await deps.settings(get().project, settings, { rearrange });
        if (rearrange) set({ rearranging: false });
        if (result.status !== "saved") {
          set({ save: before });
          return result.status === "ratio" || result.status === "system" ? result.status : result;
        }
        const renamed = result.name !== get().project;
        // A Rearrange from the Layout setting can be undone, setting included (M45, M58).
        const undo = result.previous
          ? { undoLayout: result.previous.layout, undoSystem: result.previous.layoutSystem, canUndoRearrange: true, undoFailed: false }
          : NO_UNDO;
        set({ project: result.name, save: "saved", ...undo });
        if (renamed) handoffs.set(result.name, { save: "saved", settingsOpen: get().settingsOpen });
        return { status: "saved", name: result.name };
      } catch {
        set({ save: before, settingsFailed: true, ...(rearrange ? { rearranging: false } : {}) });
        return { status: "failed" };
      }
    }

    /** Another change to the collage is running: no second one meanwhile. */
    function busy(): boolean {
      const { importing, rearranging, removing, swapping, adding, takingOut } = get();
      return importing !== null || rearranging || removing !== null || swapping !== null || adding || takingOut !== null;
    }

    /** Crop saves, sent one after another so the last one wins. */
    let cropQueue: Promise<unknown> = Promise.resolve();
    let cropSaves = 0;

    return {
      project,
      importing: null,
      importHeic: false,
      lastImport: null,
      importFailed: false,
      dropTooBig: false,
      save: "idle",
      duplicates: [],
      toOverwrite: [],
      thumbnailVersions: {},
      arrangeOffer: null,
      rearranging: false,
      rearrangeFailed: false,
      adding: false,
      addFailed: false,
      takingOut: null,
      takeOutFailed: false,
      selected: NO_SELECTION.selected,
      selectionAnchor: NO_SELECTION.anchor,
      ...NO_UNDO,
      undoFailed: false,
      hovered: null,
      toRemove: null,
      removing: null,
      removeFailed: false,
      swapping: null,
      swapFailed: false,
      animateFrames: false,
      cropping: null,
      cropFailed: false,
      settingsOpen: limits.settingsOpen ?? false,
      settingsQuestion: null,
      settingsFailed: false,
      exporting: false,
      exportWaiting: false,
      exported: null,
      exportFailed: false,
      exportDiskFull: false,
      exportProjectFull: false,
      ...takeHandoff(project),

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
        if (!result) return result;
        if (!result.ok) {
          // Refused as a whole (too little disk space, M75): its message replaces the first answer's.
          set({ lastImport: result });
          return result;
        }
        const { lastImport, thumbnailVersions } = get();
        const versions = { ...thumbnailVersions };
        for (const name of result.imported) versions[name] = (versions[name] ?? 0) + 1;
        // Keep the first answer's messages (skipped files, files too big, too many pixels); count the overwritten photos as imported.
        const merged: ImportResult = lastImport?.ok
          ? {
              ok: true,
              imported: [...lastImport.imported, ...result.imported],
              duplicates: [],
              skipped: lastImport.skipped + result.skipped,
              ...(lastImport.tooBig ? { tooBig: lastImport.tooBig } : {}),
              ...(lastImport.tooManyPixels ? { tooManyPixels: lastImport.tooManyPixels } : {}),
            }
          : result;
        set({ lastImport: merged, thumbnailVersions: versions });
        offer(result);
        return result;
      },

      dismissArrangeOffer() {
        set({ arrangeOffer: null });
      },

      async acceptArrangeOffer() {
        const offer = get().arrangeOffer;
        if (!offer) return false;
        set({ arrangeOffer: null });
        return get().addToCollage(offer);
      },

      async addToCollage(photos) {
        if (photos.length === 0 || busy()) return false;
        const before = get().save;
        set({ adding: true, addFailed: false, save: "saving", animateFrames: false });
        try {
          const added = await deps.add(get().project, photos);
          set({ adding: false, ...(added ? { save: "saved", ...NO_UNDO, ...NO_SELECTION_STATE } : { save: before }) });
          return added;
        } catch {
          set({ adding: false, addFailed: true, save: before });
          return false;
        }
      },

      async removeFromCollage(photo) {
        if (busy()) return false;
        const before = get().save;
        set({ takingOut: photo, takeOutFailed: false, save: "saving", animateFrames: false });
        try {
          const removed = await deps.takeOut(get().project, photo);
          set({
            takingOut: null,
            ...(removed ? { save: "saved", ...NO_UNDO } : { save: before }),
            hovered: get().hovered === photo ? null : get().hovered,
          });
          return removed;
        } catch {
          set({ takingOut: null, takeOutFailed: true, save: before });
          return false;
        }
      },

      select(photo, mode, order) {
        const next = select({ selected: get().selected, anchor: get().selectionAnchor }, photo, mode, order);
        set({ selected: next.selected, selectionAnchor: next.anchor });
      },

      clearSelection() {
        if (get().selected.length > 0 || get().selectionAnchor !== null) set(NO_SELECTION_STATE);
      },

      async rearrange() {
        if (busy()) return false;
        const before = get().save;
        set({ rearranging: true, rearrangeFailed: false, arrangeOffer: null, save: "saving", animateFrames: false });
        try {
          const result = await deps.rearrange(get().project);
          if (!result) {
            set({ rearranging: false, save: before });
            return false;
          }
          const undoLayout = result.previous;
          set({
            rearranging: false,
            save: "saved",
            undoLayout,
            undoSystem: null,
            canUndoRearrange: undoLayout !== null,
            undoFailed: false,
          });
          deps.track("rearrange");
          return true;
        } catch {
          set({ rearranging: false, rearrangeFailed: true, save: before });
          return false;
        }
      },

      async undoRearrange() {
        const { undoLayout, undoSystem, canUndoRearrange } = get();
        if (!undoLayout || !canUndoRearrange || busy()) return false;
        const before = get().save;
        // Hidden at once: a second click or Cmd+Z can't send it twice.
        set({ canUndoRearrange: false, undoFailed: false, save: "saving", animateFrames: false });
        try {
          const restored = await (undoSystem ? deps.undo(get().project, undoLayout, undoSystem) : deps.undo(get().project, undoLayout));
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

      hover(photo) {
        set({ hovered: photo });
      },

      askRemove(photo) {
        set({ toRemove: photo, removeFailed: false });
      },

      cancelRemove() {
        set({ toRemove: null });
      },

      async confirmRemove() {
        const { toRemove: photo } = get();
        if (!photo || busy()) return false;
        const before = get().save;
        set({ toRemove: null, removing: photo, removeFailed: false, save: "saving", animateFrames: false });
        try {
          await deps.remove(get().project, photo);
          const offer = get().arrangeOffer?.filter((name) => name !== photo) ?? null;
          set({
            removing: null,
            save: "saved",
            ...NO_UNDO,
            arrangeOffer: offer && offer.length > 0 ? offer : null,
            hovered: get().hovered === photo ? null : get().hovered,
            selected: get().selected.filter((p) => p !== photo),
            selectionAnchor: get().selectionAnchor === photo ? null : get().selectionAnchor,
          });
          return true;
        } catch {
          set({ removing: null, removeFailed: true, save: before });
          return false;
        }
      },

      async swap(a, b) {
        if (a === b || busy()) return false;
        const before = get().save;
        set({ swapping: [a, b], swapFailed: false, save: "saving", animateFrames: true });
        try {
          const swapped = await deps.swap(get().project, a, b);
          set({ swapping: null, ...(swapped ? { save: "saved", ...NO_UNDO } : { save: before }) });
          return swapped;
        } catch {
          set({ swapping: null, swapFailed: true, save: before });
          return false;
        }
      },

      startCrop(photo, image) {
        if (busy() || get().cropping?.active) return false;
        set({ cropping: { photo, image, active: true }, cropFailed: false, animateFrames: false });
        return true;
      },

      moveCrop(image) {
        const { cropping } = get();
        if (cropping?.active) set({ cropping: { ...cropping, image } });
      },

      async saveCrop() {
        const { cropping } = get();
        if (!cropping) return false;
        const { photo, image } = cropping;
        const { cropX, cropY } = cropOf(image);
        const before = get().save;
        cropSaves++;
        set({ save: "saving", cropFailed: false });
        const run = cropQueue.then(() => deps.crop(get().project, photo, cropX, cropY));
        cropQueue = run.catch(() => {});
        let saved = false;
        try {
          saved = await run;
          set(saved ? { save: "saved", ...NO_UNDO } : { save: before });
        } catch {
          set({ cropFailed: true, save: before });
        }
        cropSaves--;
        const now = get().cropping;
        if (cropSaves === 0 && now && !now.active) set({ cropping: null });
        return saved;
      },

      endCrop() {
        const { cropping } = get();
        if (!cropping) return;
        set({ cropping: cropSaves > 0 ? { ...cropping, active: false } : null });
      },

      setSettingsOpen(open) {
        set({ settingsOpen: open });
      },

      async saveSettings(settings) {
        const before = get().save;
        const first = await sendSettings(settings, false, before);
        if (first !== "ratio" && first !== "system") return first;
        set({ settingsQuestion: first === "ratio" ? { kind: "ratio" } : { kind: "system", system: settings.layoutSystem } });
        const choice = await new Promise<QuestionChoice>((resolve) => {
          answerSettingsQuestion = resolve;
        });
        if (choice === "cancel") return { status: "cancelled" };
        const second = await sendSettings(settings, true, before);
        // Asked again: the layout changed meanwhile; treat it as cancelled.
        return second === "ratio" || second === "system" ? { status: "cancelled" } : second;
      },

      async exportCollage() {
        if (get().exporting || get().save === "saving") return null;
        set({ exporting: true, exportWaiting: false, exported: null, exportFailed: false, exportDiskFull: false, exportProjectFull: false });
        try {
          const file = await deps.exportCollage(get().project, {
            onWaiting: () => set({ exportWaiting: get().exporting }),
            onStarted: () => set({ exportWaiting: false }),
          });
          set({ exporting: false, exportWaiting: false, exported: file });
          deps.track("export-done");
          return file;
        } catch (error) {
          const diskFull = error instanceof ExportDiskFull;
          const projectFull = error instanceof ExportProjectFull;
          set({
            exporting: false,
            exportWaiting: false,
            exportFailed: !diskFull && !projectFull,
            exportDiskFull: diskFull,
            exportProjectFull: projectFull,
          });
          return null;
        }
      },

      answerSettingsQuestion(choice) {
        const answer = answerSettingsQuestion;
        answerSettingsQuestion = null;
        // Rearrange: busy at once, before the request goes out.
        set({ settingsQuestion: null, ...(choice === "rearrange" && answer ? { rearranging: true, save: "saving" } : {}) });
        answer?.(choice);
      },
    };
  });
}
