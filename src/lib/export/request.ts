/**
 * Browser side of the export (spec M50): asks the export route to build the collage and gives the
 * address to download the file from. No server code: safe to import in client components.
 */

/** The export couldn't be made: network error, no layout, unknown project, or an error on the server. */
export class ExportFailed extends Error {}

const projectUrl = (project: string) => `/api/projects/${encodeURIComponent(project)}`;

/** Exports the project's collage on the server; answers the file name written in `exports/`. */
export async function requestExport(
  project: string,
  options: { fetch?: typeof globalThis.fetch } = {},
): Promise<string> {
  const fetch = options.fetch ?? globalThis.fetch;
  let response: Response;
  try {
    response = await fetch(`${projectUrl(project)}/export`, { method: "POST" });
  } catch (error) {
    throw new ExportFailed("The export request failed", { cause: error });
  }
  if (!response.ok) throw new ExportFailed(`The export answered ${response.status}`);
  const body = (await response.json().catch(() => null)) as { file?: unknown } | null;
  if (typeof body?.file !== "string") throw new ExportFailed("The export answered no file name");
  return body.file;
}

/** Where the browser downloads an export from (the download route). */
export function downloadUrl(project: string, file: string): string {
  return `${projectUrl(project)}/exports/${encodeURIComponent(file)}`;
}
