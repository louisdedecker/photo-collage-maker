/**
 * Analytics with a self-hosted Umami (spec M99, M100), in the hosted mode only. Umami sets no
 * cookies; it sees page views and five events, never a session ID, file name, photo or anything the
 * user typed. Session pages are sent as `/s/[session]` by Umami's before-send hook (the tracker's
 * `data-before-send`, which it calls with every page view and event before sending), the query and
 * hash dropped, in the page address and in the referrer. Safe in the browser: no file access.
 */
import type { AppConfig } from "@/lib/config";

/** The Umami tracker to load, or null: none. */
export type UmamiScript = { src: string; websiteId: string };

/** The tracker, only in the hosted mode with both its address and the site ID set (M99). */
export function umamiScript(
  config: Pick<AppConfig, "appMode" | "umamiScriptUrl" | "umamiWebsiteId">,
): UmamiScript | null {
  if (config.appMode !== "hosted_single_session") return null;
  if (!config.umamiScriptUrl || !config.umamiWebsiteId) return null;
  return { src: config.umamiScriptUrl, websiteId: config.umamiWebsiteId };
}

/** The global function the tracker calls before each send (`data-before-send`). */
export const BEFORE_SEND = "collageBeforeSend";

/**
 * The before-send hook, as the inline script that defines it before the tracker loads (so the very
 * first page view goes through it too). Plain ES2015, run as written: unit tests evaluate this text.
 * An address it can't read is sent empty.
 */
export const BEFORE_SEND_SOURCE = `window.${BEFORE_SEND}=function(type,payload){
function hide(address){
if(!address)return address;
try{
var url=new URL(address,location.href);
url.search="";url.hash="";
url.pathname=url.pathname.replace(/^\\/s\\/[^/]+/,"/s/[session]");
return url.toString();
}catch(e){return "";}
}
var out=Object.assign({},payload);
out.url=hide(out.url);
out.referrer=hide(out.referrer);
return out;
};`;

/** The only events sent (M100). */
export type AnalyticsEvent = "session-created" | "photos-imported" | "rearrange" | "export-done" | "delete-now";

type Umami = { track: (event: string, data?: Record<string, number>) => unknown };

/** Sends one event when the tracker is loaded (hosted mode with Umami set); else does nothing. */
export function track(event: "photos-imported", data: { count: number }): void;
export function track(event: Exclude<AnalyticsEvent, "photos-imported">): void;
export function track(event: AnalyticsEvent, data?: { count: number }): void {
  if (typeof window === "undefined") return;
  const umami = (window as { umami?: Umami }).umami;
  try {
    umami?.track(event, data);
  } catch {
    // Analytics never gets in the way.
  }
}
