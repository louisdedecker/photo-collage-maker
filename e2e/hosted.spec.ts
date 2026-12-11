import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { listSessionFolders, listSessionsEntries, resetSessions, setSessionCreatedAt } from "./projects-dir";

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

const GONE = "This collage doesn’t exist or was deleted. Collages are deleted 4 hours after they’re started.";

test("an unknown or malformed session address shows the gone page, with a 404 (M90)", async ({ page }) => {
  for (const path of [`/s/${crypto.randomUUID()}`, "/s/abc"]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(404);
    await expect(page.getByText(GONE)).toBeVisible();
  }
  await page.screenshot({ path: "test-results/hosted-gone.png" });
  await page.getByRole("link", { name: "Start a new collage" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("button", { name: "Start a collage" })).toBeVisible();
  expect(await listSessionsEntries()).toEqual([]);
});

test("the project pages are not found in the hosted mode (M91)", async ({ request }) => {
  expect((await request.get("/projects/Holiday")).status()).toBe(404);
});

test("a started session's address opens again on reload, and in another browser (M84)", async ({ page, browser }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start a collage" }).click();
  await expect(page).toHaveURL(UUID);
  const address = page.url();
  const photo = await sharp({ create: { width: 400, height: 300, channels: 3, background: { r: 200, g: 120, b: 80 } } })
    .jpeg()
    .toBuffer();
  await page.waitForLoadState("networkidle");
  await page.getByTestId("big-files-input").setInputFiles({ name: "IMG_7.jpg", mimeType: "image/jpeg", buffer: photo });
  await page.getByRole("alertdialog").getByRole("button", { name: "Arrange", exact: true }).click();
  await expect(page.locator('[data-photo="IMG_7.jpg"]')).toHaveCount(1);

  const response = await page.reload();
  expect(response?.status()).toBe(200);
  await expect(page.locator('[data-photo="IMG_7.jpg"]')).toHaveCount(1);

  const other = await browser.newContext({ locale: "en-US" });
  const otherPage = await other.newPage();
  expect((await otherPage.goto(address))?.status()).toBe(200);
  await expect(otherPage.locator('[data-photo="IMG_7.jpg"]')).toHaveCount(1);
  await expect(otherPage.getByText(/64×48 cm · 300 dpi · 1 photo used/).filter({ visible: true })).toBeVisible();
  await other.close();
});

test("a session whose hours are up shows the gone page (M86, M90)", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start a collage" }).click();
  await expect(page).toHaveURL(UUID);
  const id = page.url().match(UUID)![1];

  await setSessionCreatedAt(id, new Date(Date.now() - 5 * 60 * 60 * 1000));
  const response = await page.reload();
  expect(response?.status()).toBe(404);
  await expect(page.getByText(GONE)).toBeVisible();
});

test("an expired session's import and thumbnail addresses answer 404 (M95)", async ({ page, request }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start a collage" }).click();
  await expect(page).toHaveURL(UUID);
  const id = page.url().match(UUID)![1];
  const photo = await sharp({ create: { width: 400, height: 300, channels: 3, background: { r: 90, g: 200, b: 120 } } })
    .jpeg()
    .toBuffer();
  await page.waitForLoadState("networkidle");
  await page.getByTestId("big-files-input").setInputFiles({ name: "IMG_3.jpg", mimeType: "image/jpeg", buffer: photo });
  await expect(page.getByRole("alertdialog").getByText("Arrange 1 photo automatically?")).toBeVisible();
  const thumbnail = `/api/projects/${id}/thumbnails/IMG_3.jpg`;
  expect((await request.get(thumbnail)).status()).toBe(200);

  await setSessionCreatedAt(id, new Date(Date.now() - 5 * 60 * 60 * 1000));
  const upload = await request.post(`/api/projects/${id}/photos`, {
    multipart: { files: { name: "IMG_4.jpg", mimeType: "image/jpeg", buffer: photo } },
  });
  expect(upload.status()).toBe(404);
  expect((await request.get(thumbnail)).status()).toBe(404);
  // The folder is still on disk (no cleanup yet): only the expiry refuses.
  expect(await listSessionFolders()).toEqual([id]);
});
