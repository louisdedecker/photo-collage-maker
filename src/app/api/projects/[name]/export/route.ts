/**
 * Export route (spec M47–M49): `POST /api/projects/<name>/export` builds the collage from the
 * originals at full size and saves it in the project's `exports/`. Answers `{ file }` with the
 * file name written; 404 for an unknown project, 409 when the project has no layout (M52), 422 when
 * its size or DPI breaks the limits (M68, M69).
 */
import { config } from "@/lib/config";
import { exportProject } from "@/lib/export";
import { storage, StorageError } from "@/lib/storage";

export async function POST(_request: Request, ctx: RouteContext<"/api/projects/[name]/export">) {
  const { name } = await ctx.params;
  try {
    const result = await exportProject(storage, name, new Date(), {
      maxExportMp: config.maxExportMp,
      maxPhotoMp: config.maxPhotoMp,
    });
    if (!result.ok && result.reason === "too-big") {
      return Response.json({ error: "The export size breaks the limits" }, { status: 422 });
    }
    if (!result.ok) return Response.json({ error: "The project has no layout" }, { status: 409 });
    return Response.json({ file: result.file });
  } catch (error) {
    if (error instanceof StorageError && error.kind === "not-found") {
      return Response.json({ error: error.message }, { status: 404 });
    }
    throw error;
  }
}
