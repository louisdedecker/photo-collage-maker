/**
 * Upload cap (spec M71): the browser sends only the files that can be imported, and the import route
 * refuses a request bigger than the biggest drop that could be imported. Pure: works in the browser
 * and on the server.
 */
import type { ImportResult } from "./index";
import { BYTES_PER_MB, storedName } from "./plan";

/** What the browser left out of a drop: unsupported or hidden files (M18), photos over the size limit (M18b). */
export type LeftOut = { skipped: number; tooBig: number };

/**
 * Splits a drop into the files to send and the counts of those left out, with the same rules as the
 * server's plan: a file that isn't a photo is skipped whatever its size; a photo bigger than
 * `maxPhotoMb` is too big. No limit when `maxPhotoMb` is missing.
 */
export function filterDrop<T extends { path: string; file: { size: number } }>(
  files: readonly T[],
  maxPhotoMb?: number,
): LeftOut & { send: T[] } {
  const maxBytes = maxPhotoMb === undefined ? Infinity : maxPhotoMb * BYTES_PER_MB;
  const send: T[] = [];
  let skipped = 0;
  let tooBig = 0;
  for (const f of files) {
    if (!storedName(f.path)) skipped++;
    else if (f.file.size > maxBytes) tooBig++;
    else send.push(f);
  }
  return { send, skipped, tooBig };
}

/** The server's answer, with the files the browser left out added to its counts, as if it had seen them. */
export function withBrowserSkips(result: ImportResult, leftOut: LeftOut, maxPhotoMb: number): ImportResult {
  const tooBig = (result.tooBig?.files ?? 0) + leftOut.tooBig;
  return {
    ...result,
    skipped: result.skipped + leftOut.skipped,
    ...(tooBig > 0 ? { tooBig: { files: tooBig, limitMb: result.tooBig?.limitMb ?? maxPhotoMb } } : {}),
  };
}

/** Room for the multipart headers and the `overwrite` fields around the photos. */
const UPLOAD_MARGIN_MB = 10;

/** The biggest import request accepted, in bytes: `maxPhotos` × `maxPhotoMb` plus 10 MB. */
export function uploadCap(maxPhotos: number, maxPhotoMb: number): number {
  return (maxPhotos * maxPhotoMb + UPLOAD_MARGIN_MB) * BYTES_PER_MB;
}

/** True when a request's `Content-Length` is missing, unreadable or over `cap`: refuse it before reading the body. */
export function uploadTooBig(contentLength: string | null, cap: number): boolean {
  if (contentLength === null || !/^\d+$/.test(contentLength.trim())) return true;
  return Number(contentLength) > cap;
}

/** True when a drop holds a HEIC photo that will be sent: the server converts it to JPG, which is slow (M19). */
export function hasHeic(files: readonly { path: string; file: { size: number } }[], maxPhotoMb?: number): boolean {
  return filterDrop(files, maxPhotoMb).send.some((f) => storedName(f.path)?.kind === "heic");
}
