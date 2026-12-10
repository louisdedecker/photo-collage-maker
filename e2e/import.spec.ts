import { expect, test, type Page } from "@playwright/test";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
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

async function openEmptyProject(page: Page) {
  await open(page);
  await expect(page.getByText("Drop photos or a folder here")).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("");
}

test("a picked folder imports the photos of its subfolders, with progress and the skipped count (M16, M17, M18, M22, M46)", async ({
  page,
}) => {
  await openEmptyProject(page);

  await page.getByTestId("big-folder-input").setInputFiles(folder);

  await expect(page.getByText(/Importing \d+ \/ 8…/)).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Import progress" })).toBeVisible();
  await expect(page.getByText("1 file skipped (not a supported photo).")).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Saved");
  expect(await list("sources")).toEqual(expected);
  expect(await list("thumbnails")).toEqual(expected);
  // The project isn't empty any more: the big drop zone gives way to the canvas.
  await expect(page.getByText("Drop photos or a folder here")).toBeHidden();
  await expect(page.getByText("Drop photos here")).toBeVisible();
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
  await expect(page.getByRole("status")).toHaveText("Saved");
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
  await expect(page.getByRole("status")).toHaveText("");
  expect(await readdir(join(projectPath("Trip"), "sources")).catch(() => [])).toEqual([]);
});
