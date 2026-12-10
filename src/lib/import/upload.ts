/**
 * Browser side of the import (spec M15–M24): sends one drop as one request to the import route
 * (the photo limit is checked per request, M24) and follows its progress.
 */
import { readEvents } from "./events";
import type { ImportResult } from "./index";
import type { PickedFile } from "./drop";

/** The drop couldn't be imported: network error, unknown project, or an error on the server. */
export class ImportFailed extends Error {}

export async function uploadDrop(
  project: string,
  files: readonly PickedFile[],
  options: {
    onProgress?: (done: number, total: number) => void;
    /** Stored names the user chose to replace (M23). */
    overwrite?: readonly string[];
    fetch?: typeof globalThis.fetch;
  } = {},
): Promise<ImportResult> {
  const form = new FormData();
  // The path inside the dropped folder goes as the file name; the server keeps only the last part.
  for (const { file, path } of files) form.append("files", file, path);
  for (const name of options.overwrite ?? []) form.append("overwrite", name);

  const fetch = options.fetch ?? globalThis.fetch;
  let response: Response;
  try {
    response = await fetch(`/api/projects/${encodeURIComponent(project)}/photos`, { method: "POST", body: form });
  } catch (error) {
    throw new ImportFailed("The import request failed", { cause: error });
  }
  if (!response.ok || !response.body) throw new ImportFailed(`The import answered ${response.status}`);

  for await (const event of readEvents(response.body)) {
    if (event.type === "progress") options.onProgress?.(event.done, event.total);
    else if (event.type === "error") throw new ImportFailed(event.message);
    else return event.result;
  }
  throw new ImportFailed("The import ended without a result");
}
