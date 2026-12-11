/**
 * One export at a time (spec M72, §6 Waiting export, §6 Queues): an export waits for the one before
 * it, across all projects, and tells the browser through `send`. Server only.
 */
import type { Slot } from "@/lib/queue";
import type { ExportEvent } from "./events";
import type { ExportResult } from "./index";

/**
 * Runs `job` (the export) in `slot` once its turn comes, sending `waiting` (only when it has to
 * wait), `started`, then `result` or `error`. Never throws: a failed export frees the slot and is
 * sent as an error. A `send` that throws (the browser left) cancels nothing: the export still runs.
 */
export async function exportInTurn(
  slot: Slot,
  job: () => Promise<ExportResult>,
  send: (event: ExportEvent) => void,
): Promise<void> {
  const tell = (event: ExportEvent) => {
    try {
      send(event);
    } catch {
      // Nobody listens any more; the export goes on.
    }
  };
  try {
    const result = await slot.run(
      () => {
        tell({ type: "started" });
        return job();
      },
      { onWait: () => tell({ type: "waiting" }) },
    );
    tell(result.ok ? { type: "result", file: result.file } : { type: "error", reason: result.reason });
  } catch (error) {
    console.error("Export failed", error);
    tell({ type: "error", reason: "failed" });
  }
}
