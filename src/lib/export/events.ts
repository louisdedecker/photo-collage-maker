/**
 * The export route's answer, streamed as one JSON event per line (NDJSON), so the browser can show
 * "Waiting for another export…" before the progress (spec M72, M50). Pure: browser and server.
 */
import { encodeLine, NDJSON_TYPE, readLines } from "@/lib/ndjson";

export type ExportEvent =
  /** Another export runs on the server: this one waits its turn (M72). */
  | { type: "waiting" }
  /** This export is being drawn now. */
  | { type: "started" }
  /** The last event of a successful export: the file written in `exports/`. */
  | { type: "result"; file: string }
  /** The export didn't happen: the project changed while it waited, it or the disk filled up (M76, M75), or the drawing failed. */
  | { type: "error"; reason: "no-layout" | "too-big" | "project-full" | "disk-full" | "failed" };

export const EXPORT_EVENTS_TYPE = NDJSON_TYPE;

export function encodeExportEvent(event: ExportEvent): string {
  return encodeLine(event);
}

export function readExportEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<ExportEvent> {
  return readLines<ExportEvent>(body);
}
