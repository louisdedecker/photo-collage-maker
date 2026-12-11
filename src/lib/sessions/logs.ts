/**
 * The address is the key (spec M101, §2): in the hosted mode the server's log never holds a session
 * ID. Errors from storage and the file system name the session's folder (`sessions/<id>/...`), and
 * Next.js logs the errors thrown in pages and actions, so the hosted server guards its console
 * (from `src/instrumentation.ts`) rather than each call. Pure, no file access.
 */
import { format } from "node:util";

/** Any UUID, as session IDs are (`crypto.randomUUID()`), in either case. */
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** The text with every session ID replaced by `[session]`. */
export function hideSessionIds(text: string): string {
  return text.replace(UUID, "[session]");
}

const LEVELS = ["log", "info", "warn", "error", "debug"] as const;
type Level = (typeof LEVELS)[number];
type Writer = (...args: unknown[]) => void;

const guarded = Symbol.for("photo-collage.console-guard");

/**
 * Makes each level of `target` (the server's `console`) write its line with session IDs hidden:
 * the arguments are formatted as `console` would (`%s`, objects, errors with their stack), then
 * written as one string. Guarding twice (dev reloads) changes nothing.
 */
export function guardConsole(target: Record<Level, Writer>): void {
  const marked = target as typeof target & { [guarded]?: true };
  if (marked[guarded]) return;
  marked[guarded] = true;
  for (const level of LEVELS) {
    const write = target[level].bind(target);
    target[level] = (...args: unknown[]) => write(hideSessionIds(format(...args)));
  }
}
