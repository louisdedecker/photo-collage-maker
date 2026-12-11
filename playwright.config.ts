import { defineConfig, devices } from "@playwright/test";
import { E2E_PROJECTS_DIR } from "./e2e/projects-dir";

const PORT = 3100;

export default defineConfig({
  testDir: "./e2e",
  // All test files share the test projects folder (and reset it): one file at a time.
  workers: 1,
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    // The tests read English texts: don't let the machine's language pick another one (M66).
    locale: "en-US",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run dev -- --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    env: { PROJECTS_DIR: E2E_PROJECTS_DIR, NEXT_DIST_DIR: ".next-e2e" },
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
