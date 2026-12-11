import { unstable_rethrow } from "next/navigation";
import { track, type AnalyticsEvent } from ".";

/**
 * [Start a collage] and [Delete now] end with a redirect (spec M82, M89): the server action's promise
 * rejects with Next's redirect error once it succeeded. Sends `event` (M100) for that error only,
 * not for a failure. `unstable_rethrow` throws Next's own errors (the redirect) and nothing else.
 */
export function trackOnRedirect(
  error: unknown,
  event: Extract<AnalyticsEvent, "session-created" | "delete-now">,
  send: (event: Extract<AnalyticsEvent, "session-created" | "delete-now">) => void = track,
): void {
  try {
    unstable_rethrow(error);
  } catch {
    send(event);
  }
}
