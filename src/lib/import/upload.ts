/**
 * Browser side of the import (spec M15–M24, M71): leaves out the files that can't be imported, sends
 * the rest of the drop as one request to the import route (the photo limit is checked per request,
 * M24) and follows its progress, after waiting for another import when the server runs one (M77).
 */
import { readEvents } from "./events";
import { filterDrop, withBrowserSkips } from "./filter";
import type { ImportResult } from "./index";
import type { PickedFile } from "./drop";

/** The drop couldn't be imported: network error, unknown project, or an error on the server. */
export class ImportFailed extends Error {}

/** The import route refused the request as too big to read (413, M71): drop fewer photos at a time. */
export class DropTooBig extends ImportFailed {}

export async function uploadDrop(
  project: string,
  files: readonly PickedFile[],
  options: {
    onProgress?: (done: number, total: number) => void;
    /** Another import runs on the server: this one waits its turn (M77). */
    onWaiting?: () => void;
    /** This import's turn came. */
    onStarted?: () => void;
    /** Stored names the user chose to replace (M23). */
    overwrite?: readonly string[];
    /**
     * Photos bigger than this, in MB, aren't sent and are counted as too big in the answer, as are
     * unsupported files as skipped (M18, M18b, M71); only unsupported files are left out when missing.
     */
    maxPhotoMb?: number;
    fetch?: typeof globalThis.fetch;
  } = {},
): Promise<ImportResult> {
  const { send, ...leftOut } = filterDrop(files, options.maxPhotoMb);
  const withLeftOut = (result: ImportResult) => withBrowserSkips(result, leftOut, options.maxPhotoMb ?? 0);
  if (send.length === 0) return withLeftOut({ ok: true, imported: [], duplicates: [], skipped: 0 });

  const form = new FormData();
  // The path inside the dropped folder goes as the file name; the server keeps only the last part.
  for (const { file, path } of send) form.append("files", file, path);
  for (const name of options.overwrite ?? []) form.append("overwrite", name);

  const fetch = options.fetch ?? globalThis.fetch;
  let response: Response;
  try {
    response = await fetch(`/api/projects/${encodeURIComponent(project)}/photos`, { method: "POST", body: form });
  } catch (error) {
    throw new ImportFailed("The import request failed", { cause: error });
  }
  if (response.status === 413) throw new DropTooBig("The import request is too big");
  if (!response.ok || !response.body) throw new ImportFailed(`The import answered ${response.status}`);

  for await (const event of readEvents(response.body)) {
    if (event.type === "waiting") options.onWaiting?.();
    else if (event.type === "started") options.onStarted?.();
    else if (event.type === "progress") options.onProgress?.(event.done, event.total);
    else if (event.type === "error") throw new ImportFailed(event.message);
    else return withLeftOut(event.result);
  }
  throw new ImportFailed("The import ended without a result");
}
