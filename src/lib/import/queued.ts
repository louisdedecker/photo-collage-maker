/**
 * One import at a time (spec M77, §6 Queues): an import waits for the one before it, across all
 * projects, and tells the browser through `send`. Imports have their own slot, so an import and an
 * export run side by side. Server only.
 */
import type { Slot } from "@/lib/queue";
import type { ImportEvent } from "./events";
import type { ImportResult } from "./index";

/**
 * Runs `job` (the import's prepare-and-save loop) in `slot` once its turn comes, sending `waiting`
 * (only when it has to wait), `started`, then `result` or `error`. Never throws: a failed import frees
 * the slot and is sent as an error. A `send` that throws (the browser left) cancels nothing: the
 * import still runs.
 */
export async function importInTurn(
  slot: Slot,
  job: () => Promise<ImportResult>,
  send: (event: ImportEvent) => void,
): Promise<void> {
  const tell = (event: ImportEvent) => {
    try {
      send(event);
    } catch {
      // Nobody listens any more; the import goes on.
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
    tell({ type: "result", result });
  } catch (error) {
    console.error("Import failed", error);
    tell({ type: "error", message: error instanceof Error ? error.message : "Import failed" });
  }
}
