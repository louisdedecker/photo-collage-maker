/**
 * Browser side of the export (spec M50, M72): asks the export route to build the collage, passes on
 * "waiting for another export", and gives the address to download the file from. No server code:
 * safe to import in client components.
 */
import { readExportEvents } from "./events";

/** The export couldn't be made: network error, no layout, unknown project, or an error on the server. */
export class ExportFailed extends Error {}

/** The server refused the export: the file would leave too little free disk space (507, M75). */
export class ExportDiskFull extends ExportFailed {}

const projectUrl = (project: string) => `/api/projects/${encodeURIComponent(project)}`;

export type RequestExportOptions = {
  fetch?: typeof globalThis.fetch;
  /** Another export runs on the server: this one waits its turn (M72). */
  onWaiting?: () => void;
  /** This export is being drawn now. */
  onStarted?: () => void;
};

/** Exports the project's collage on the server; answers the file name written in `exports/`. */
export async function requestExport(project: string, options: RequestExportOptions = {}): Promise<string> {
  const fetch = options.fetch ?? globalThis.fetch;
  let response: Response;
  try {
    response = await fetch(`${projectUrl(project)}/export`, { method: "POST" });
  } catch (error) {
    throw new ExportFailed("The export request failed", { cause: error });
  }
  if (response.status === 507) throw new ExportDiskFull("Not enough disk space");
  if (!response.ok) throw new ExportFailed(`The export answered ${response.status}`);
  if (!response.body) throw new ExportFailed("The export answered nothing");
  try {
    for await (const event of readExportEvents(response.body)) {
      if (event.type === "waiting") options.onWaiting?.();
      else if (event.type === "started") options.onStarted?.();
      else if (event.type === "result" && typeof event.file === "string") return event.file;
      else if (event.type === "error" && event.reason === "disk-full") throw new ExportDiskFull("Not enough disk space");
      else if (event.type === "error") throw new ExportFailed(`The export failed: ${event.reason}`);
    }
  } catch (error) {
    if (error instanceof ExportFailed) throw error;
    throw new ExportFailed("The export answer was cut", { cause: error });
  }
  throw new ExportFailed("The export answered no file name");
}

/** Where the browser downloads an export from (the download route). */
export function downloadUrl(project: string, file: string): string {
  return `${projectUrl(project)}/exports/${encodeURIComponent(file)}`;
}
