import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { umamiScript } from "@/lib/analytics";
import { readConfig } from "@/lib/config";
import { AnalyticsScript } from "./analytics-script";

const HOSTED = {
  APP_MODE: "hosted_single_session",
  UMAMI_SCRIPT_URL: "https://umami-analytics.supertoaster.be/script.js",
  UMAMI_WEBSITE_ID: "0c1d2e3f-0000-4000-8000-000000000000",
};

const render = (env: Record<string, string | undefined>) =>
  renderToString(<AnalyticsScript script={umamiScript(readConfig(env))} />);

describe("AnalyticsScript (M99)", () => {
  it("loads the tracker in the hosted mode, after its before-send hook", () => {
    const html = render(HOSTED);
    expect(html).toContain(`src="${HOSTED.UMAMI_SCRIPT_URL}"`);
    expect(html).toContain(`data-website-id="${HOSTED.UMAMI_WEBSITE_ID}"`);
    expect(html).toContain('data-before-send="collageBeforeSend"');
    expect(html.indexOf("window.collageBeforeSend=")).toBeLessThan(html.indexOf("data-before-send"));
  });

  it("renders no tag in the local mode", () => {
    expect(render({ ...HOSTED, APP_MODE: "local" })).toBe("");
  });

  it("renders no tag when a value is empty", () => {
    expect(render({ ...HOSTED, UMAMI_SCRIPT_URL: "" })).toBe("");
    expect(render({ ...HOSTED, UMAMI_WEBSITE_ID: "" })).toBe("");
  });
});
