import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { listSessionFolders, listSessionsEntries, resetSessions } from "./projects-dir";

// The hosted mode's one E2E file (APP_MODE=hosted_single_session, its own dev server and sessions
// folder: see playwright.config.ts). The tests share that folder: run them one after another.
test.describe.configure({ mode: "serial" });

const UUID = /\/s\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/;

test.beforeEach(async () => {
  await resetSessions();
});

test("the start page creates nothing; [Start a collage] opens the session's project screen, where photos import and arrange (M81, M82, M84)", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Photo Collage Maker" })).toBeVisible();
  await expect(page.getByText("Turn your photos into one collage, ready to print.")).toBeVisible();
  await expect(page.getByText("Your photos are deleted 4 hours after you start.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Projects" })).toHaveCount(0);
  await page.screenshot({ path: "test-results/hosted-start.png" });
  expect(await listSessionsEntries()).toEqual([]);

  await page.getByRole("button", { name: "Start a collage" }).click();
  await expect(page).toHaveURL(UUID);
  const id = page.url().match(UUID)![1];
  expect(await listSessionFolders()).toEqual([id]);
  await expect(page.getByText(/64×48 cm · 300 dpi/).filter({ visible: true })).toBeVisible();

  const photo = await sharp({ create: { width: 400, height: 300, channels: 3, background: { r: 80, g: 120, b: 200 } } })
    .jpeg()
    .toBuffer();
  await page.waitForLoadState("networkidle");
  await page.getByTestId("big-files-input").setInputFiles({ name: "IMG_1.jpg", mimeType: "image/jpeg", buffer: photo });
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByText("Arrange 1 photo automatically?")).toBeVisible();
  await dialog.getByRole("button", { name: "Arrange", exact: true }).click();
  await expect(page.locator("[data-photo]")).toHaveCount(1);
  await page.screenshot({ path: "test-results/hosted-collage.png" });
  // The hosted mode has no shared presets file (§5 Data).
  expect(await listSessionsEntries()).toEqual([id]);
});
