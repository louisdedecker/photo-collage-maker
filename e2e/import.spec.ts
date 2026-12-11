import { expect, test, type Page } from "@playwright/test";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { addProject, projectPath, resetProjects } from "./projects-dir";

// These tests share the test projects folder: run them one after another.
test.describe.configure({ mode: "serial" });

/** A noisy JPG: big enough that the server takes a moment per photo, so the progress shows. */
function photo(width = 2400, height = 1800): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: "#808080", noise: { type: "gaussian", mean: 128, sigma: 40 } } })
    .jpeg()
    .toBuffer();
}

let folder: string;

test.beforeAll(async () => {
  // trip/ with photos in two subfolders and one .txt
  folder = join(await mkdtemp(join(tmpdir(), "collage-e2e-")), "trip");
  await mkdir(join(folder, "day 1"), { recursive: true });
  await mkdir(join(folder, "day 2"), { recursive: true });
  const jpg = await photo();
  for (let i = 1; i <= 4; i++) await writeFile(join(folder, "day 1", `IMG_${i}.jpg`), jpg);
  for (let i = 5; i <= 8; i++) await writeFile(join(folder, "day 2", `IMG_${i}.jpg`), jpg);
  await writeFile(join(folder, "notes.txt"), "not a photo");
});

test.afterAll(async () => {
  await rm(join(folder, ".."), { recursive: true, force: true });
});

test.beforeEach(async () => {
  await resetProjects();
  await addProject("Trip");
});

const list = async (sub: string) => (await readdir(join(projectPath("Trip"), sub))).sort();
const expected = ["IMG_1.jpg", "IMG_2.jpg", "IMG_3.jpg", "IMG_4.jpg", "IMG_5.jpg", "IMG_6.jpg", "IMG_7.jpg", "IMG_8.jpg"];

/** Opens the project and waits until the page is hydrated, so the pickers react. */
async function open(page: Page) {
  await page.goto("/projects/Trip");
  await page.waitForLoadState("networkidle");
}

/** Drops files on the left pane's drop zone, through a real drop event. */
async function dropFiles(page: Page, files: { name: string; type: string; buffer: Buffer }[]) {
  const dataTransfer = await page.evaluateHandle(
    (list) => {
      const transfer = new DataTransfer();
      for (const { name, type, data } of list) {
        transfer.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], name, { type }));
      }
      return transfer;
    },
    files.map(({ name, type, buffer }) => ({ name, type, data: buffer.toString("base64") })),
  );
  const zone = page.getByText("Drop photos here");
  await zone.dispatchEvent("dragover", { dataTransfer });
  await zone.dispatchEvent("drop", { dataTransfer });
}

/** Answers the offer to arrange (M29) with Later, so the canvas stays empty. */
async function later(page: Page) {
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "Later" }).click();
  await expect(dialog).toBeHidden();
}

async function openEmptyProject(page: Page) {
  await open(page);
  await expect(page.getByText("Drop photos or a folder here")).toBeVisible();
  await expect(page.locator("footer [role=status]")).toHaveText("");
}

test("a picked folder imports the photos of its subfolders, with progress and the skipped count (M16, M17, M18, M22, M46)", async ({
  page,
}) => {
  await openEmptyProject(page);

  await page.getByTestId("big-folder-input").setInputFiles(folder);

  await expect(page.getByText(/Importing \d+ \/ 8…/)).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Import progress" })).toBeVisible();
  await expect(page.getByText("1 file skipped (not a supported photo).")).toBeVisible();
  await later(page);
  await expect(page.locator("footer [role=status]")).toHaveText("Saved");
  expect(await list("sources")).toEqual(expected);
  expect(await list("thumbnails")).toEqual(expected);
  // The project isn't empty any more: the big drop zone gives way to the canvas.
  await expect(page.getByText("Drop photos or a folder here")).toBeHidden();
  await expect(page.getByText("Drop photos here")).toBeVisible();
});

test("after an import the grid shows every thumbnail and the counter matches (M25, M26)", async ({ page }) => {
  await openEmptyProject(page);
  await expect(page.getByText("0 / 100")).toBeVisible();

  await page.getByTestId("big-folder-input").setInputFiles(folder);

  await later(page);
  const grid = page.getByRole("list", { name: "Imported photos" });
  await expect(grid.getByRole("img")).toHaveCount(8);
  await expect(page.getByText("8 / 100")).toBeVisible();
  for (const name of expected) {
    const img = grid.getByRole("img", { name, exact: true });
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
  }
});

test("a photo dropped again asks per file: Ignore keeps the old one, Overwrite replaces it (M23)", async ({ page }) => {
  await openEmptyProject(page);
  const first = await photo(300, 200);
  await page.getByTestId("big-files-input").setInputFiles({ name: "IMG_1.jpg", mimeType: "image/jpeg", buffer: first });
  await expect(page.getByText("1 / 100")).toBeVisible();
  await later(page);
  const stored = () => readFile(join(projectPath("Trip"), "sources", "IMG_1.jpg"));
  expect((await stored()).equals(first)).toBe(true);

  const second = await photo(200, 300);
  const again = [{ name: "IMG_1.jpg", type: "image/jpeg", buffer: second }];
  const dialog = page.getByRole("alertdialog");

  await dropFiles(page, again);
  await expect(dialog.getByText("IMG_1.jpg already exists.")).toBeVisible();
  await dialog.getByRole("button", { name: "Ignore" }).click();
  await expect(dialog).toBeHidden();
  expect((await stored()).equals(first)).toBe(true);

  await dropFiles(page, again);
  await expect(dialog.getByText("IMG_1.jpg already exists.")).toBeVisible();
  await dialog.getByRole("button", { name: "Overwrite" }).click();
  await expect(dialog.getByText("IMG_1.jpg already exists.")).toBeHidden();
  await expect.poll(async () => (await stored()).equals(second)).toBe(true);
  // Still no layout: the overwritten photo is offered for arranging again.
  await later(page);
  await expect(page.locator("footer [role=status]")).toHaveText("Saved");
  await expect(page.getByText("1 / 100")).toBeVisible();
  // The grid loads the new (portrait) thumbnail.
  const img = page.getByRole("list", { name: "Imported photos" }).getByRole("img", { name: "IMG_1.jpg" });
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalHeight > el.naturalWidth)).toBe(true);
});

test("IMG_1.heic dropped when IMG_1.jpg exists asks too (M23)", async ({ page }) => {
  await openEmptyProject(page);
  await page.getByTestId("big-files-input").setInputFiles({ name: "IMG_1.jpg", mimeType: "image/jpeg", buffer: await photo(300, 200) });
  await expect(page.getByText("1 / 100")).toBeVisible();
  await later(page);

  const heic = await readFile(join(__dirname, "..", "src", "lib", "import", "fixtures", "photo.heic"));
  await dropFiles(page, [{ name: "IMG_1.heic", type: "image/heic", buffer: heic }]);
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByText("IMG_1.jpg already exists.")).toBeVisible();
  await dialog.getByRole("button", { name: "Ignore" }).click();
  await expect(dialog).toBeHidden();
  expect(await list("sources")).toEqual(["IMG_1.jpg"]);
});

test("files dropped on the left pane's drop zone are imported (M15)", async ({ page }) => {
  await openEmptyProject(page);
  const jpg = (await photo(300, 200)).toString("base64");

  const dataTransfer = await page.evaluateHandle((data) => {
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], "beach.jpg", { type: "image/jpeg" }));
    transfer.items.add(new File(["hello"], "readme.txt", { type: "text/plain" }));
    return transfer;
  }, jpg);
  const zone = page.getByText("Drop photos here");
  await zone.dispatchEvent("dragover", { dataTransfer });
  await zone.dispatchEvent("drop", { dataTransfer });

  await expect(page.getByText("1 file skipped (not a supported photo).")).toBeVisible();
  await later(page);
  await expect(page.locator("footer [role=status]")).toHaveText("Saved");
  expect(await list("sources")).toEqual(["beach.jpg"]);
});

test("a drop over the photo limit is refused with the limit message (M24)", async ({ page }) => {
  // The project already holds the 100 photos the test server allows.
  const photos = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`old_${i}.jpg`, { width: 4, height: 3 }]));
  await writeFile(join(projectPath("Trip"), "layout.json"), JSON.stringify({ photos }));
  await open(page);

  await page.getByTestId("folder-input").setInputFiles(folder);

  await expect(page.getByText("No more photos fit (limit 100). This drop has 8.")).toBeVisible();
  await expect(page.getByText("1 file skipped (not a supported photo).")).toBeVisible();
  await expect(page.locator("footer [role=status]")).toHaveText("");
  expect(await readdir(join(projectPath("Trip"), "sources")).catch(() => [])).toEqual([]);
});

test("a photo over the size limit isn't uploaded: only the other photo is sent, the skipped message is as before (M18b, M71)", async ({
  page,
}) => {
  // Playwright doesn't show multipart bodies: record the files of each import request in the page.
  await page.addInitScript(() => {
    const sent: { name: string; size: number }[][] = [];
    (window as unknown as { sentFiles: typeof sent }).sentFiles = sent;
    const fetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      if (String(input).endsWith("/photos") && init?.body instanceof FormData) {
        sent.push((init.body.getAll("files") as File[]).map((f) => ({ name: f.name, size: f.size })));
      }
      return fetch(input, init);
    };
  });
  await openEmptyProject(page);
  // Over the test server's 10 MB: never sent, so its bytes don't matter.
  const big = { name: "huge.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(10_000_001, 1) };
  const small = await photo(300, 200);

  await page.getByTestId("big-files-input").setInputFiles([big, { name: "beach.jpg", mimeType: "image/jpeg", buffer: small }]);

  await expect(page.getByText("1 file skipped (over 10 MB).")).toBeVisible();
  const sent = await page.evaluate(() => (window as unknown as { sentFiles: unknown }).sentFiles);
  expect(sent).toEqual([[{ name: "beach.jpg", size: small.length }]]);
  await expect(page.getByText("1 file skipped (over 10 MB).")).toBeVisible();
  await later(page);
  await expect(page.locator("footer [role=status]")).toHaveText("Saved");
  expect(await list("sources")).toEqual(["beach.jpg"]);
});

test("a drop the server refuses as too big shows its message (M71)", async ({ page }) => {
  await openEmptyProject(page);
  // A real drop over the cap (MAX_PHOTOS × MAX_PHOTO_MB + 10 MB) would be 1 GB: answer as the route does.
  await page.route("**/api/projects/Trip/photos", (route) => route.fulfill({ status: 413, json: { error: "Request too big" } }));

  await page.getByTestId("big-files-input").setInputFiles({ name: "beach.jpg", mimeType: "image/jpeg", buffer: await photo(300, 200) });

  await expect(page.getByText("This drop is too big. Drop fewer photos at a time.")).toBeVisible();
  await expect(page.getByText("The import failed. Try again.")).toBeHidden();
  await expect(page.locator("footer [role=status]")).toHaveText("");
});
