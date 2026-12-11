import { describe, expect, it, vi } from "vitest";
import { readConfig } from "@/lib/config";
import { BEFORE_SEND, BEFORE_SEND_SOURCE, track, umamiScript } from ".";

const SESSION = "3f2b8c1e-9a4d-4e2f-8b6a-1c2d3e4f5a6b";
const HOSTED = {
  APP_MODE: "hosted_single_session",
  UMAMI_SCRIPT_URL: "https://umami-analytics.supertoaster.be/script.js",
  UMAMI_WEBSITE_ID: "0c1d2e3f-0000-4000-8000-000000000000",
};

/** Runs the hook's source as the browser would, on a page at `href`. */
function beforeSend(href: string) {
  const window: Record<string, unknown> = {};
  new Function("window", "location", BEFORE_SEND_SOURCE)(window, new URL(href));
  return window[BEFORE_SEND] as (type: string, payload: Record<string, unknown>) => Record<string, unknown>;
}

describe("umamiScript (M99)", () => {
  it("is set in the hosted mode when both the script address and the site ID are set", () => {
    expect(umamiScript(readConfig(HOSTED))).toEqual({ src: HOSTED.UMAMI_SCRIPT_URL, websiteId: HOSTED.UMAMI_WEBSITE_ID });
  });

  it("is null in the local mode", () => {
    expect(umamiScript(readConfig({ ...HOSTED, APP_MODE: "local" }))).toBeNull();
    expect(umamiScript(readConfig({ ...HOSTED, APP_MODE: undefined }))).toBeNull();
  });

  it("is null when either value is empty", () => {
    expect(umamiScript(readConfig({ ...HOSTED, UMAMI_SCRIPT_URL: "" }))).toBeNull();
    expect(umamiScript(readConfig({ ...HOSTED, UMAMI_WEBSITE_ID: " " }))).toBeNull();
    expect(umamiScript(readConfig({ APP_MODE: "hosted_single_session" }))).toBeNull();
  });
});

describe("the before-send hook (M100)", () => {
  const hook = beforeSend(`https://collage.example/s/${SESSION}`);

  it("sends a session page as /s/[session]", () => {
    const out = hook("event", { website: "w", url: `https://collage.example/s/${SESSION}`, referrer: "" });
    expect(out.url).toBe("https://collage.example/s/[session]");
    expect(out.website).toBe("w");
  });

  it("drops the query and the hash", () => {
    expect(hook("event", { url: `https://collage.example/s/${SESSION}?x` }).url).toBe("https://collage.example/s/[session]");
    expect(hook("event", { url: `https://collage.example/s/${SESSION}?x=1#y` }).url).toBe("https://collage.example/s/[session]");
    expect(hook("event", { url: "https://collage.example/?deleted" }).url).toBe("https://collage.example/");
  });

  it("hides the session in the referrer too", () => {
    const out = hook("event", { url: "https://collage.example/legal", referrer: `https://collage.example/s/${SESSION}` });
    expect(out.url).toBe("https://collage.example/legal");
    expect(out.referrer).toBe("https://collage.example/s/[session]");
  });

  it("leaves other pages alone", () => {
    expect(hook("event", { url: "https://collage.example/" }).url).toBe("https://collage.example/");
    expect(hook("event", { url: "https://collage.example/legal" }).url).toBe("https://collage.example/legal");
  });

  it("reads a path relative to the page", () => {
    expect(hook("event", { url: `/s/${SESSION}?x` }).url).toBe("https://collage.example/s/[session]");
  });

  it("keeps the event's name and data, and never the session ID", () => {
    const out = hook("event", { url: `https://collage.example/s/${SESSION}`, name: "photos-imported", data: { count: 3 } });
    expect(out).toMatchObject({ name: "photos-imported", data: { count: 3 } });
    expect(JSON.stringify(out)).not.toContain(SESSION);
  });
});

describe("track (M100)", () => {
  it("does nothing without the Umami script", () => {
    vi.stubGlobal("window", {});
    expect(() => track("rearrange")).not.toThrow();
    vi.unstubAllGlobals();
  });

  it("sends the event, with the count only for photos imported", () => {
    const send = vi.fn();
    vi.stubGlobal("window", { umami: { track: send } });
    track("session-created");
    track("photos-imported", { count: 4 });
    expect(send.mock.calls).toEqual([["session-created", undefined], ["photos-imported", { count: 4 }]]);
    vi.unstubAllGlobals();
  });
});
