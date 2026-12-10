/**
 * Files from a drop or a picker, folders and subfolders included (spec M15, M16, M17), each with its
 * path inside the drop (e.g. `trip/day 1/IMG_1.jpg`). Browser only; no React.
 */

/** A file to import and its path inside the drop. */
export type PickedFile = { file: File; path: string };

/** The parts of the browser's `FileSystemEntry` used here (so tests can pass plain objects). */
export type EntryLike = {
  isFile: boolean;
  isDirectory: boolean;
  fullPath: string;
  file?: (ok: (file: File) => void, fail?: (error: unknown) => void) => void;
  createReader?: () => { readEntries: (ok: (entries: EntryLike[]) => void, fail?: (error: unknown) => void) => void };
};

function readFile(entry: EntryLike): Promise<File> {
  return new Promise((resolve, reject) => entry.file!(resolve, reject));
}

/** All entries of a folder: the reader hands them out in batches until it returns none. */
async function readFolder(entry: EntryLike): Promise<EntryLike[]> {
  const reader = entry.createReader!();
  const all: EntryLike[] = [];
  while (true) {
    const batch = await new Promise<EntryLike[]>((resolve, reject) => reader.readEntries(resolve, reject));
    if (batch.length === 0) return all;
    all.push(...batch);
  }
}

/** Walks dropped entries, folders depth first, in the order the browser lists them. */
export async function filesFromEntries(entries: readonly EntryLike[]): Promise<PickedFile[]> {
  const files: PickedFile[] = [];
  for (const entry of entries) {
    if (entry.isDirectory) files.push(...(await filesFromEntries(await readFolder(entry))));
    else if (entry.isFile) files.push({ file: await readFile(entry), path: entry.fullPath.replace(/^\/+/, "") });
  }
  return files;
}

/**
 * The files of a drop. Call it inside the drop handler: the browser empties `dataTransfer` once the
 * handler returns, so the entries are taken before the first `await`.
 */
export function filesFromDrop(data: DataTransfer): Promise<PickedFile[]> {
  const entries: EntryLike[] = [];
  const loose: PickedFile[] = [];
  for (const item of Array.from(data.items)) {
    if (item.kind !== "file") continue;
    const entry = item.webkitGetAsEntry?.() as EntryLike | null | undefined;
    if (entry) entries.push(entry);
    else {
      const file = item.getAsFile();
      if (file) loose.push({ file, path: file.name });
    }
  }
  return filesFromEntries(entries).then((files) => [...files, ...loose]);
}

/** The files of a file or folder picker; a picked folder gives each file's path inside it. */
export function filesFromInput(files: Iterable<File>): PickedFile[] {
  return Array.from(files, (file) => ({ file, path: file.webkitRelativePath || file.name }));
}
