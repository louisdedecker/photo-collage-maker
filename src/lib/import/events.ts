/**
 * The import route's answer, streamed as one JSON event per line (NDJSON), so the browser can show
 * "Importing 12 / 40…" while the server works (spec M22). Pure: works in the browser and on the server.
 */
import { encodeLine, NDJSON_TYPE, readLines } from "@/lib/ndjson";
import type { ImportResult } from "./index";

export type ImportEvent =
  /** Another import runs on the server: this one waits its turn (M77). Sent only when it has to wait. */
  | { type: "waiting" }
  /** This import's turn came: its photos are being prepared now. */
  | { type: "started" }
  /** `done` of `total` photos written; skipped files and duplicates aren't counted. */
  | { type: "progress"; done: number; total: number }
  /** The last event of a successful import. */
  | { type: "result"; result: ImportResult }
  /** The import stopped on an error; what was written before it stays. */
  | { type: "error"; message: string };

export const IMPORT_EVENTS_TYPE = NDJSON_TYPE;

export function encodeEvent(event: ImportEvent): string {
  return encodeLine(event);
}

/** Reads the events of a streamed answer, in order. */
export function readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<ImportEvent> {
  return readLines<ImportEvent>(body);
}
