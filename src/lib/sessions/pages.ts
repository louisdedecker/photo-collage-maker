/**
 * Which pages answer in which mode (spec M84, M90, M91), decided before rendering so the status is
 * a real 404: with Cache Components a page that calls `notFound()` has already sent a 200 shell.
 * Pure: whether a session is alive is passed in.
 */
import type { AppMode } from "@/lib/config";

/** `ok`: render the page; `gone`: the gone page (M90, 404); `not-found`: the plain 404 page. */
export type PageAnswer = "ok" | "gone" | "not-found";

const SESSION_PAGE = /^\/s(?:\/|$)/;
const PROJECT_PAGES = /^\/projects(?:\/|$)/;
const LEGAL_PAGE = /^\/legal\/?$/;
const SESSION_ID_SEGMENT = /^\/s\/([^/]+)$/;

/**
 * Local mode: session addresses and the legal page (M97) are not found. Hosted mode: `/projects/...` is not found (M91) and
 * `/s/<sessionId>` shows its session while it's alive, else the gone page (M90). Anything else: ok.
 */
export async function pageAnswer(
  pathname: string,
  mode: AppMode,
  isAlive: (sessionId: string) => Promise<boolean>,
): Promise<PageAnswer> {
  if (mode === "local") return SESSION_PAGE.test(pathname) || LEGAL_PAGE.test(pathname) ? "not-found" : "ok";
  if (PROJECT_PAGES.test(pathname)) return "not-found";
  if (!SESSION_PAGE.test(pathname)) return "ok";
  const id = pathname.match(SESSION_ID_SEGMENT)?.[1];
  return id !== undefined && (await isAlive(id)) ? "ok" : "gone";
}

/**
 * Headers every page answers with (M101, §2 The address is the key). Hosted mode: no referrer, so a
 * link or a resource on another site never gets the session's address. Local mode: none (M80). Set
 * per request by the proxy, so the mode is read when the server runs, not baked in at build.
 */
export function pageHeaders(mode: AppMode): Record<string, string> {
  return mode === "hosted_single_session" ? { "Referrer-Policy": "no-referrer" } : {};
}
