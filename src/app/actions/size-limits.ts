/**
 * The export size limits checked again on the server (spec M68, M69, §2 Protected server): the
 * settings form shows the message sooner, but a client can send anything. Not a server action file.
 */
import { config } from "@/lib/config";
import { sizeProblem } from "@/lib/size";
import type { Settings } from "@/lib/storage";

type ExportSize = Pick<Settings, "width" | "height" | "unit" | "dpi">;

/** Throws a `RangeError` when the size or DPI breaks a limit. */
export function assertExportSize(size: ExportSize): void {
  const problem = sizeProblem(size, config.maxExportMp);
  if (problem) throw new RangeError(`The export size breaks the ${problem.rule} limit`);
}

/** Whether `next` changes the export size or DPI of `saved`. */
export function sizeChanged(saved: ExportSize, next: ExportSize): boolean {
  return saved.width !== next.width || saved.height !== next.height || saved.unit !== next.unit || saved.dpi !== next.dpi;
}
