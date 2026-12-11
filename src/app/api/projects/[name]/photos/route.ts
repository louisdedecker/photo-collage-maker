/**
 * Import route (spec M18–M24): `POST /api/projects/<name>/photos`, multipart form data with
 * `files` (one entry per dropped file; its file name may hold folders) and `overwrite`
 * (one entry per stored name the user chose to replace, M23). Overwritten photos in the collage
 * then keep their place (M23c); new photos stay in the library until the user adds them (M29, M38).
 * Answers with a stream of `ImportEvent`s, one JSON object per line: progress (M22), then the
 * `ImportResult` (or an error). An unknown project is a 404, a bad request a 400, before any stream.
 * A request without a `Content-Length`, or bigger than `MAX_PHOTOS` × `MAX_PHOTO_MB` + 10 MB, is a 413,
 * before its body is read (M71). A drop that would leave less free disk space than `MIN_FREE_DISK_MB`
 * is answered `disk-full`, one that would take the project over `MAX_PROJECT_MB` `project-full`; nothing
 * is written then (M75, M76).
 */
import { placeImported } from "@/lib/arrange";
import { config } from "@/lib/config";
import type { Photo } from "@/lib/layout";
import { importPhotos, type DroppedFile } from "@/lib/import";
import { uploadCap, uploadTooBig } from "@/lib/import/filter";
import { encodeEvent, IMPORT_EVENTS_TYPE, type ImportEvent } from "@/lib/import/events";
import { storage, StorageError } from "@/lib/storage";

export async function POST(request: Request, ctx: RouteContext<"/api/projects/[name]/photos">) {
  if (uploadTooBig(request.headers.get("content-length"), uploadCap(config.maxPhotos, config.maxPhotoMb))) {
    return Response.json({ error: "Request too big" }, { status: 413 });
  }
  const { name } = await ctx.params;
  let before: Photo[];
  try {
    before = await storage.readPhotos(name);
  } catch (error) {
    if (error instanceof StorageError && error.kind === "not-found") {
      return Response.json({ error: error.message }, { status: 404 });
    }
    throw error;
  }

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

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: ImportEvent) => controller.enqueue(encoder.encode(encodeEvent(event)));
      try {
        const result = await importPhotos(storage, name, files, {
          maxPhotos: config.maxPhotos,
          maxPhotoMb: config.maxPhotoMb,
          maxPhotoMp: config.maxPhotoMp,
          minFreeDiskMb: config.minFreeDiskMb,
          maxProjectMb: config.maxProjectMb,
          overwrite,
          onProgress: (done, total) => send({ type: "progress", done, total }),
        });
        if (result.ok && result.imported.length > 0) {
          await placeImported(storage, name, before, result.imported, Math.floor(Math.random() * 2 ** 31));
        }
        send({ type: "result", result });
      } catch (error) {
        console.error("Import failed", error);
        send({ type: "error", message: error instanceof Error ? error.message : "Import failed" });
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": IMPORT_EVENTS_TYPE, "Cache-Control": "no-store" } });
}
