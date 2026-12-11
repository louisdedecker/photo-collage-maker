import { NextResponse, type NextRequest } from "next/server";
import { config as appConfig } from "@/lib/config";
import { findSession } from "@/lib/sessions";
import { pageAnswer, pageHeaders } from "@/lib/sessions/pages";
import { storage } from "@/lib/storage";

/**
 * Runs before every page (not the API routes nor Next.js's own files).
 * - Sets the headers every page answers with (spec M101: no referrer in the hosted mode), here rather
 *   than in `next.config` headers, which a build bakes in: the mode is read when the server runs.
 * - Sets the HTTP status of the session, project and legal pages before they render (spec M90, M91):
 *   with Cache Components the page itself can only stream its not-found UI after a 200 shell. The
 *   pages still decide what they show (gone page, plain not found); this only makes the status a 404.
 *   Server actions (POST) pass through: the actions answer for themselves.
 */
export async function proxy(request: NextRequest) {
  const headers = pageHeaders(appConfig.appMode);
  if (request.method !== "GET" && request.method !== "HEAD") return withHeaders(NextResponse.next(), headers);
  const answer = await pageAnswer(request.nextUrl.pathname, appConfig.appMode, async (id) =>
    Boolean(await findSession(storage, id, { sessionHours: appConfig.sessionHours })),
  );
  const response = answer === "ok" ? NextResponse.next() : NextResponse.rewrite(request.nextUrl, { status: 404 });
  return withHeaders(response, headers);
}

function withHeaders(response: NextResponse, headers: Record<string, string>): NextResponse {
  for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
  return response;
}

// Every page; the API routes (uploads stream through untouched) and Next.js's files are left out.
export const config = { matcher: ["/((?!api/|_next/).*)"] };
