import { NextResponse, type NextRequest } from "next/server";
import { config as appConfig } from "@/lib/config";
import { findSession } from "@/lib/sessions";
import { pageAnswer } from "@/lib/sessions/pages";
import { storage } from "@/lib/storage";

/**
 * Sets the HTTP status of the session, project and legal pages before they render (spec M90, M91): with
 * Cache Components the page itself can only stream its not-found UI after a 200 shell. The pages
 * still decide what they show (gone page, plain not found); this only makes the status a 404.
 * Server actions (POST) pass through: the actions answer for themselves.
 */
export async function proxy(request: NextRequest) {
  if (request.method !== "GET" && request.method !== "HEAD") return NextResponse.next();
  const answer = await pageAnswer(request.nextUrl.pathname, appConfig.appMode, async (id) =>
    Boolean(await findSession(storage, id, { sessionHours: appConfig.sessionHours })),
  );
  return answer === "ok" ? NextResponse.next() : NextResponse.rewrite(request.nextUrl, { status: 404 });
}

export const config = { matcher: ["/s/:path*", "/projects/:path*", "/legal"] };
