import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { E2E_SESSIONS_DIR, HOSTED_CONTACT_EMAIL, listSessionFolders, listSessionsEntries, resetSessions, setSessionCreatedAt } from "./projects-dir";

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
  await expect(page.getByText(/42×29\.7 cm · 300 dpi/).filter({ visible: true })).toBeVisible();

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

test("importing HEIC photos warns that converting them may be slow; JPG photos don't (M19)", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start a collage" }).click();
  await expect(page).toHaveURL(UUID);
  await page.waitForLoadState("networkidle");
  // Hold the upload a moment, so the import is still running when the test looks.
  await page.route("**/api/projects/*/photos", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });
  const warning = page.getByText("Import needs to convert the image format (HEIC). This may be slow.");

  const heic = await readFile(join(__dirname, "..", "src", "lib", "import", "fixtures", "photo.heic"));
  await page.getByTestId("big-files-input").setInputFiles({ name: "IMG_1.heic", mimeType: "image/heic", buffer: heic });
  await expect(warning).toBeVisible();
  await expect(page.getByRole("alertdialog").getByText("Arrange 1 photo automatically?")).toBeVisible();
  await expect(warning).toHaveCount(0);
  await page.getByRole("alertdialog").getByRole("button", { name: "Later" }).click();

  const photo = await sharp({ create: { width: 40, height: 30, channels: 3, background: { r: 1, g: 2, b: 3 } } }).jpeg().toBuffer();
  await page.getByTestId("files-input").setInputFiles({ name: "IMG_2.jpg", mimeType: "image/jpeg", buffer: photo });
  await expect(page.getByText(/^Importing/)).toBeVisible();
  await expect(warning).toHaveCount(0);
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
  await expect(otherPage.getByText(/42×29\.7 cm · 300 dpi · 1 photo used/).filter({ visible: true })).toBeVisible();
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

test("the session's project screen: Settings open, link notice, no name, no \"← Projects\", no Name field, the built-in presets read-only (M85, M92, M93)", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start a collage" }).click();
  await expect(page).toHaveURL(UUID);
  const id = page.url().match(UUID)![1];
  await page.waitForLoadState("networkidle");

  await expect(page.getByText("Anyone with this link can see your photos. Don't share it.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Projects" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: id })).toHaveCount(0);
  await expect(page.getByText(id)).toHaveCount(0);

  // Settings is open when the screen opens, so the visitor sees the size can be changed.
  await expect(page.getByRole("button", { name: "Settings" })).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByLabel("DPI")).toBeVisible();
  await expect(page.getByLabel("Name")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save current size as preset" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Delete preset/ })).toHaveCount(0);
  await page.getByRole("combobox", { name: "Preset" }).click();
  await expect(page.getByRole("option")).toHaveText(["Puzzle landscape", "Puzzle portrait", "A4 landscape", "A4 portrait", "A3 landscape", "A3 portrait"]);
  await page.screenshot({ path: "test-results/hosted-project-screen.png" });

  // A preset still fills and saves the size: the form sends the session ID as the name (M91, M93).
  await page.getByRole("option", { name: "Puzzle portrait" }).click();
  await expect(page.getByText(/48×64 cm · 300 dpi/).filter({ visible: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText(/48×64 cm · 300 dpi/).filter({ visible: true })).toBeVisible();
  expect(await listSessionsEntries()).toEqual([id]);
});

test("export twice: the session's exports/ holds one file, the latest (M94)", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start a collage" }).click();
  await expect(page).toHaveURL(UUID);
  const id = page.url().match(UUID)![1];
  const photo = await sharp({ create: { width: 400, height: 300, channels: 3, background: { r: 60, g: 160, b: 90 } } })
    .jpeg()
    .toBuffer();
  await page.waitForLoadState("networkidle");
  // A small export, so the test stays quick: 72 dpi.
  await page.getByLabel("DPI").fill("72");
  await page.getByLabel("DPI").press("Enter");
  await expect(page.getByText(/42×29\.7 cm · 72 dpi/).filter({ visible: true })).toBeVisible();
  await page.getByTestId("big-files-input").setInputFiles({ name: "IMG_5.jpg", mimeType: "image/jpeg", buffer: photo });
  await page.getByRole("alertdialog").getByRole("button", { name: "Arrange", exact: true }).click();
  await expect(page.locator("[data-photo]")).toHaveCount(1);

  const exportButton = page.getByRole("button", { name: "Export" });
  const exports = join(__dirname, "..", E2E_SESSIONS_DIR, id, "exports");
  const lastExport = page.getByTestId("last-export");
  await exportButton.click();
  await expect(lastExport).toHaveText(/^Last export: exported_.*\.jpg$/, { timeout: 30_000 });
  const first = (await lastExport.textContent())!.replace("Last export: ", "");
  expect(await readdir(exports)).toEqual([first]);

  await expect(exportButton).toBeEnabled();
  await exportButton.click();
  await expect(lastExport).not.toHaveText(`Last export: ${first}`, { timeout: 30_000 });
  const second = (await lastExport.textContent())!.replace("Last export: ", "");
  expect(second).not.toBe(first);
  expect(await readdir(exports)).toEqual([second]);
});

test("the time left shows next to [Delete now]; [Delete] deletes the session and opens the start page (M88, M89)", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start a collage" }).click();
  await expect(page).toHaveURL(UUID);
  const address = page.url();
  const id = address.match(UUID)![1];
  await page.waitForLoadState("networkidle");

  const timeLeft = page.getByTestId("time-left");
  await expect(timeLeft).toHaveText(/^Deleted in (4 h|3 h 59 min)$/);
  await expect(timeLeft).not.toHaveAttribute("data-warning");
  await page.screenshot({ path: "test-results/hosted-time-left.png" });

  // [Cancel] keeps everything.
  await page.getByRole("button", { name: "Delete now" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByText("Delete your collage and photos now? This can’t be undone.")).toBeVisible();
  await page.screenshot({ path: "test-results/hosted-delete-dialog.png" });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  expect(await listSessionFolders()).toEqual([id]);

  await page.getByRole("button", { name: "Delete now" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page).toHaveURL(/\/\?deleted$/);
  await expect(page.getByText("Your collage and photos were deleted.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Start a collage" })).toBeVisible();
  await expect(page.getByText("The collage couldn’t be deleted. Try again.")).toHaveCount(0);
  await page.screenshot({ path: "test-results/hosted-deleted.png" });
  expect(await listSessionFolders()).toEqual([]);

  const response = await page.goto(address);
  expect(response?.status()).toBe(404);
  await expect(page.getByText(GONE)).toBeVisible();
});

test("in the last 30 minutes the time left is amber with the export warning (M88)", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start a collage" }).click();
  await expect(page).toHaveURL(UUID);
  const id = page.url().match(UUID)![1];

  await setSessionCreatedAt(id, new Date(Date.now() - (3 * 60 + 45) * 60 * 1000));
  await page.reload();
  await page.waitForLoadState("networkidle");
  const timeLeft = page.getByTestId("time-left");
  await expect(timeLeft).toHaveText(/^Deleted in 1[45] min/);
  await expect(timeLeft).toContainText("Export your collage before it’s deleted.");
  await expect(timeLeft).toHaveAttribute("data-warning", "true");
  await expect(timeLeft).toHaveCSS("background-color", "rgb(217, 119, 6)");
  await page.screenshot({ path: "test-results/hosted-time-left-warning.png" });
});

test("a session that expires with the page open: the next action shows the gone page (M86, M90)", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Start a collage" }).click();
  await expect(page).toHaveURL(UUID);
  const id = page.url().match(UUID)![1];
  await page.waitForLoadState("networkidle");

  await setSessionCreatedAt(id, new Date(Date.now() - 5 * 60 * 60 * 1000));
  await page.getByLabel("DPI").fill("200");
  await page.getByLabel("DPI").press("Enter");
  await expect(page.getByText(GONE)).toBeVisible();
  await expect(page.getByTestId("time-left")).toHaveCount(0);
});

test("the footer's Legal link opens the legal page; the contact address is a mailto link, never in the HTML (M97, M98)", async ({
  page,
  request,
}) => {
  // The address is put together in the browser: the HTML the server sends never holds it.
  for (const path of ["/", "/legal", `/s/${crypto.randomUUID()}`]) {
    expect(await (await request.get(path)).text()).not.toContain(HOSTED_CONTACT_EMAIL);
  }

  await page.goto("/");
  const footer = page.locator("footer");
  await expect(footer.getByRole("link", { name: HOSTED_CONTACT_EMAIL })).toHaveAttribute("href", `mailto:${HOSTED_CONTACT_EMAIL}`);
  await footer.getByRole("link", { name: "Legal" }).click();
  await expect(page).toHaveURL(/\/legal$/);
  await expect(page).toHaveTitle("Legal notice and privacy");
  await expect(page.getByRole("heading", { name: "Legal notice and privacy" })).toBeVisible();
  for (const heading of [
    "Who runs this site",
    "Free demo, as is",
    "Your photos, your responsibility",
    "Deleted after 4 hours",
    "The link is the key",
    "No backups",
    "Report illegal content",
    "Liability",
    "Privacy: what we process and why",
    "Your rights",
    "Applicable law",
  ]) {
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  }
  await expect(page.getByText("Belgian law applies.")).toBeVisible();
  await expect(page.getByText("Last updated: December 11, 2026")).toBeVisible();
  await expect(page.getByText("They are deleted after 30 days.")).toBeVisible();
  await expect(page.getByText("The site is hosted by OVHcloud in France.")).toBeVisible();
  await expect(page.getByRole("link", { name: "dataprotectionauthority.be" })).toHaveAttribute(
    "href",
    "https://www.dataprotectionauthority.be",
  );
  // The contact lines: who runs the site, reports, your rights, and the footer.
  await expect(page.getByRole("link", { name: HOSTED_CONTACT_EMAIL })).toHaveCount(4);
  await page.screenshot({ path: "test-results/hosted-legal.png", fullPage: true });

  // "← Back" returns to the page the user came from; opened directly, it goes to the start page.
  await page.getByRole("link", { name: "← Back" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/legal");
  await page.getByRole("link", { name: "← Back" }).click();
  await expect(page).toHaveURL(/\/$/);

  // The gone page and the project screen have the same footer links.
  await page.goto(`/s/${crypto.randomUUID()}`);
  await expect(page.locator("footer").getByRole("link", { name: "Legal" })).toBeVisible();
  await page.goto("/");
  await page.getByRole("button", { name: "Start a collage" }).click();
  await expect(page).toHaveURL(UUID);
  const statusBar = page.locator("footer").filter({ visible: true });
  await expect(statusBar.getByRole("link", { name: "Legal" })).toBeVisible();
  await expect(statusBar.getByRole("link", { name: HOSTED_CONTACT_EMAIL })).toBeVisible();
  await page.screenshot({ path: "test-results/hosted-footer.png" });

  // From a collage, "← Back" on the legal page returns to the collage (its address is the only key).
  const session = page.url();
  await statusBar.getByRole("link", { name: "Legal" }).click();
  await expect(page).toHaveURL(/\/legal$/);
  await page.getByRole("link", { name: "← Back" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(session);
});

test("every page tells the browser to send no referrer: the start page, a session, the legal page, the gone page (M101)", async ({
  page,
}) => {
  const start = await page.goto("/");
  expect(start?.headers()["referrer-policy"]).toBe("no-referrer");
  await page.getByRole("button", { name: "Start a collage" }).click();
  await expect(page).toHaveURL(UUID);

  const session = await page.goto(page.url());
  expect(session?.status()).toBe(200);
  expect(session?.headers()["referrer-policy"]).toBe("no-referrer");
  for (const path of ["/legal", `/s/${crypto.randomUUID()}`]) {
    const response = await page.goto(path);
    expect(response?.headers()["referrer-policy"]).toBe("no-referrer");
  }
});
