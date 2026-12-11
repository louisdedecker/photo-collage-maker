/**
 * Download route (spec M50): `GET /api/projects/<name>/exports/<file>` sends an exported JPG as an
 * attachment, so [Download] saves it through the browser. 404 for an unknown project or file; in the hosted mode
 * also for a project that isn't an alive session (M95).
 */
import { projectReachable } from "@/lib/sessions/guard";
import { storage, StorageError } from "@/lib/storage";

export async function GET(_request: Request, ctx: RouteContext<"/api/projects/[name]/exports/[file]">) {
  const { name, file } = await ctx.params;
  if (!(await projectReachable(name))) return new Response(null, { status: 404 });
  let bytes: Uint8Array;
  try {
    bytes = await storage.readExport(name, file);
  } catch (error) {
    if (error instanceof StorageError) return new Response(null, { status: 404 });
    throw error;
  }
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file)}`,
      "Cache-Control": "no-store",
    },
  });
}
