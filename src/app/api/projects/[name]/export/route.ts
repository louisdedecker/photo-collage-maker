/**
 * Export route (spec M47–M49, M72): `POST /api/projects/<name>/export` builds the collage from the
 * originals at full size and saves it in the project's `exports/`. One export runs at a time on the
 * server, across all projects: the answer is a stream of `ExportEvent`s, one JSON object per line:
 * `waiting` (only when another export runs), `started`, then `result` with the file name written
 * (or `error`). Before any stream: 404 for an unknown project (in the hosted
 * mode, one that isn't an alive session, M95), 409 when the project has no layout
 * (M52), 422 when its size or DPI breaks the limits (M68, M69), 507 when the file would leave less
 * free disk space than `MIN_FREE_DISK_MB` (M75), or when the project's photos and exports already take
 * `MAX_PROJECT_MB` (M76); the 507's `reason` says which (`disk-full`, `project-full`); checked again
 * when its turn comes.
 * In the hosted mode a new export replaces the session's previous one once it's saved (M94).
 * Leaving the page cancels nothing: the export still runs and lands in `exports/` (§6 Waiting export).
 */
import { config } from "@/lib/config";
import { exportProblem, exportProject } from "@/lib/export";
import { encodeExportEvent, EXPORT_EVENTS_TYPE, type ExportEvent } from "@/lib/export/events";
import { exportInTurn } from "@/lib/export/queued";
import { sharedSlot } from "@/lib/queue";
import { projectReachable } from "@/lib/sessions/guard";
import { storage, StorageError } from "@/lib/storage";

export async function POST(_request: Request, ctx: RouteContext<"/api/projects/[name]/export">) {
  const { name } = await ctx.params;
  if (!(await projectReachable(name))) return Response.json({ error: "Project not found" }, { status: 404 });
  const limits = {
    maxExportMp: config.maxExportMp,
    maxPhotoMp: config.maxPhotoMp,
    minFreeDiskMb: config.minFreeDiskMb,
    maxProjectMb: config.maxProjectMb,
  };
  try {
    const problem = await exportProblem(storage, name, limits);
    if (problem === "disk-full") return Response.json({ error: "Not enough disk space", reason: problem }, { status: 507 });
    if (problem === "project-full") return Response.json({ error: "The project is full", reason: problem }, { status: 507 });
    if (problem === "too-big") return Response.json({ error: "The export size breaks the limits" }, { status: 422 });
    if (problem) return Response.json({ error: "The project has no layout" }, { status: 409 });
  } catch (error) {
    if (error instanceof StorageError && error.kind === "not-found") {
      return Response.json({ error: error.message }, { status: 404 });
    }
    throw error;
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ExportEvent) => controller.enqueue(encoder.encode(encodeExportEvent(event)));
      // The file is named after the time it is drawn, not the time it was asked for.
      const latestOnly = config.appMode === "hosted_single_session";
      await exportInTurn(sharedSlot("export"), () => exportProject(storage, name, new Date(), { ...limits, latestOnly }), send);
      try {
        controller.close();
      } catch {
        // The browser left: nothing to close.
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": EXPORT_EVENTS_TYPE, "Cache-Control": "no-store" } });
}
