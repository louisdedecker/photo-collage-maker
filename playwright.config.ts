import { defineConfig, devices } from "@playwright/test";
import { E2E_PROJECTS_DIR, E2E_REPOSITORY_URL, E2E_SESSIONS_DIR, HOSTED_CONTACT_EMAIL } from "./e2e/projects-dir";

const PORT = 3100;
/** The hosted mode's dev server (`APP_MODE=hosted_single_session`), for `e2e/hosted.spec.ts` only. */
const HOSTED_PORT = 3101;
const HOSTED_SPEC = /hosted\.spec\.ts$/;

export default defineConfig({
  testDir: "./e2e",
  // All test files share the test projects folder (and reset it): one file at a time.
  workers: 1,
  reporter: "list",
  use: {
    // The tests read English texts: don't let the machine's language pick another one (M66).
    locale: "en-US",
  },
  projects: [
    {
      name: "chromium",
      testIgnore: HOSTED_SPEC,
      use: { ...devices["Desktop Chrome"], baseURL: `http://localhost:${PORT}` },
    },
    {
      name: "hosted",
      testMatch: HOSTED_SPEC,
      use: { ...devices["Desktop Chrome"], baseURL: `http://localhost:${HOSTED_PORT}` },
    },
  ],
  webServer: [
    {
      command: `npm run dev -- --port ${PORT}`,
      url: `http://localhost:${PORT}`,
      env: { PROJECTS_DIR: E2E_PROJECTS_DIR, NEXT_DIST_DIR: ".next-e2e", APP_MODE: "local", REPOSITORY_URL: E2E_REPOSITORY_URL },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    {
      command: `npm run dev -- --port ${HOSTED_PORT}`,
      url: `http://localhost:${HOSTED_PORT}`,
      env: {
        PROJECTS_DIR: E2E_SESSIONS_DIR,
        NEXT_DIST_DIR: ".next-e2e-hosted",
        APP_MODE: "hosted_single_session",
        CONTACT_EMAIL: HOSTED_CONTACT_EMAIL,
      },
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
