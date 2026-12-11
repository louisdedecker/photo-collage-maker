/**
 * Streamed answers as one JSON object per line (NDJSON), so the browser can follow a long job on the
 * server (import progress M22, waiting export M72). Pure: works in the browser and on the server.
 */

export const NDJSON_TYPE = "application/x-ndjson";

export function encodeLine(value: unknown): string {
  return `${JSON.stringify(value)}\n`;
}

/** Reads the objects of a streamed answer, in order. */
export async function* readLines<T>(body: ReadableStream<Uint8Array>): AsyncGenerator<T> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  while (true) {
    const { done, value } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const lines = buffer.split("\n");
    buffer = done ? "" : (lines.pop() ?? "");
    for (const line of lines) if (line.trim()) yield JSON.parse(line) as T;
    if (done) return;
  }
}
