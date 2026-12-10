/**
 * Import route (spec M18–M24): `POST /api/projects/<name>/photos`, multipart form data with
 * `files` (one entry per dropped file; its file name may hold folders) and `overwrite`
 * (one entry per stored name the user chose to replace, M23). Answers with an `ImportResult`.
 */
import { config } from "@/lib/config";
import { importPhotos, type DroppedFile } from "@/lib/import";
import { storage, StorageError } from "@/lib/storage";

export async function POST(request: Request, ctx: RouteContext<"/api/projects/[name]/photos">) {
  const { name } = await ctx.params;
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Expected multipart form data" }, { status: 400 });
  }
  const files: DroppedFile[] = [];
  for (const entry of form.getAll("files")) {
    if (typeof entry === "string") return Response.json({ error: "files must be files" }, { status: 400 });
    files.push({ name: entry.name, data: new Uint8Array(await entry.arrayBuffer()) });
  }
  const overwrite = form.getAll("overwrite").filter((value) => typeof value === "string");

  try {
    return Response.json(await importPhotos(storage, name, files, { maxPhotos: config.maxPhotos, overwrite }));
  } catch (error) {
    if (error instanceof StorageError && error.kind === "not-found") {
      return Response.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof StorageError) return Response.json({ error: error.message }, { status: 400 });
    throw error;
  }
}
