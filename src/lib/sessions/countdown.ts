/**
 * The time left of a hosted session, for the top bar (spec M88, §6 Hosted mode): whole minutes,
 * rounded down; amber in the last 30 minutes. Pure and browser-safe: the text itself is the
 * message `Session.timeLeft`, filled with `parts`.
 */

const MINUTE_MS = 60 * 1000;

/** The last minutes in which the time left warns (M88). */
export const WARNING_MINUTES = 30;

/** The values of `Session.timeLeft`: `form` picks "3 h 20 min", "4 h", "31 min" or "less than a minute". */
export type TimeLeftParts = { form: "hoursMinutes" | "hours" | "minutes" | "underMinute"; hours: number; minutes: number };

export type TimeLeft = {
  parts: TimeLeftParts;
  /** Shown in amber with "Export your collage before it's deleted." */
  warning: boolean;
  /** Milliseconds until the shown text changes; null once the time is up. */
  nextChangeMs: number | null;
};

/** The time left at `now` before `expiresAt` (both in ms); never negative. */
export function timeLeft(expiresAt: number, now: number): TimeLeft {
  const ms = Math.max(0, expiresAt - now);
  const total = Math.floor(ms / MINUTE_MS);
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  const form = total === 0 ? "underMinute" : hours === 0 ? "minutes" : minutes === 0 ? "hours" : "hoursMinutes";
  return {
    parts: { form, hours, minutes },
    // By the shown minutes, so "30 min" is always amber.
    warning: total <= WARNING_MINUTES,
    nextChangeMs: ms === 0 ? null : (ms % MINUTE_MS) + 1,
  };
}
