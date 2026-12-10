/**
 * The import route's answer, streamed as one JSON event per line (NDJSON), so the browser can show
 * "Importing 12 / 40…" while the server works (spec M22). Pure: works in the browser and on the server.
 */
import type { ImportResult } from "./index";

export type ImportEvent =
  /** `done` of `total` photos written; skipped files and duplicates aren't counted. */
  | { type: "progress"; done: number; total: number }
  /** The last event of a successful import. */
  | { type: "result"; result: ImportResult }
  /** The import stopped on an error; what was written before it stays. */
  | { type: "error"; message: string };

export const IMPORT_EVENTS_TYPE = "application/x-ndjson";

export function encodeEvent(event: ImportEvent): string {
  return `${JSON.stringify(event)}\n`;
}

/** Reads the events of a streamed answer, in order. */
export async function* readEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<ImportEvent> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split("\n");
    buffer = done ? "" : (lines.pop() ?? "");
    for (const line of lines) if (line.trim()) yield JSON.parse(line) as ImportEvent;
    if (done) return;
  }
}
