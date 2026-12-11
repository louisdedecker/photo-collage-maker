/**
 * Thumbnail route (spec M26, §2 the browser only loads thumbnails): `GET /api/projects/<name>/thumbnails/<photo>`.
 * The browser checks back each time (`no-cache`) and gets a 304 while the thumbnail is unchanged,
 * so an overwritten photo (M23) shows its new thumbnail. 404 for an unknown project or photo; in the
 * hosted mode also for a project that isn't an alive session (M95).
 */
import { createHash } from "node:crypto";
import { projectReachable } from "@/lib/sessions/guard";
import { storage, StorageError } from "@/lib/storage";

const TYPES: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

export async function GET(request: Request, ctx: RouteContext<"/api/projects/[name]/thumbnails/[photo]">) {
  const { name, photo } = await ctx.params;
  if (!(await projectReachable(name))) return new Response(null, { status: 404 });
  let bytes: Uint8Array;
  try {
    bytes = await storage.readThumbnail(name, photo);
  } catch (error) {
    if (error instanceof StorageError) return new Response(null, { status: 404 });
    throw error;
  }

  const etag = `"${createHash("sha1").update(bytes).digest("base64url")}"`;
  const headers = { ETag: etag, "Cache-Control": "no-cache" };
  if (request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });

  const type = TYPES[photo.slice(photo.lastIndexOf(".") + 1).toLowerCase()] ?? "application/octet-stream";
  return new Response(new Uint8Array(bytes), { headers: { ...headers, "Content-Type": type } });
}
