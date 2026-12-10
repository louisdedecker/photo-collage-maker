import { expect, test, type Page } from "@playwright/test";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import type { Frames } from "../src/lib/layout/types";
import { addProject, projectPath, resetProjects } from "./projects-dir";

/** Six plain-colour photos, so the export's pixel at each frame centre tells which photo is there. */
const COLOURS = [
  [220, 40, 40],
  [40, 200, 40],
  [40, 40, 220],
  [220, 220, 40],
  [40, 220, 220],
  [220, 40, 220],
] as const;

async function photos() {
  return Promise.all(
    COLOURS.map(async ([r, g, b], i) => {
      const [width, height] = i % 2 === 0 ? [400, 300] : [300, 400];
      const buffer = await sharp({ create: { width, height, channels: 3, background: { r, g, b } } }).jpeg().toBuffer();
      return { name: `IMG_${i + 1}.jpg`, mimeType: "image/jpeg", buffer };
    }),
  );
}

const statusBar = (page: Page) => page.locator("footer[role=status]");
const exportButton = (page: Page) => page.getByRole("button", { name: "Export" });

test.beforeEach(async () => {
  await resetProjects();
  await addProject("Trip"); // 64 × 48 cm, 300 dpi
});

test("export: progress, then the message and [Download]; the file is full size, 300 dpi, the same layout (M47–M52)", async ({
  page,
}) => {
  await page.goto("/projects/Trip");
  await page.waitForLoadState("networkidle");
  // No layout yet: Export unavailable (M52); no last export in the status bar.
  await expect(exportButton(page)).toBeDisabled();
  await expect(page.getByTestId("last-export")).toHaveCount(0);

  await page.getByTestId("big-files-input").setInputFiles(await photos());
  await page.getByRole("alertdialog").getByRole("button", { name: "Arrange" }).click();
  await expect(page.locator("[data-photo]")).toHaveCount(6);
  await expect(statusBar(page)).toHaveText("Saved");
  await expect(exportButton(page)).toBeEnabled();

  // [Export] turns into a progress bar, then "Exported exported_….jpg" with [Download] (M50).
  await exportButton(page).click();
  await expect(page.getByRole("progressbar", { name: "Exporting…" })).toBeVisible();
  await page.screenshot({ path: "test-results/export-progress.png" });
  const message = page.getByText(/^Exported exported_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}(_\d+)?\.jpg$/);
  await expect(message).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("progressbar")).toHaveCount(0);
  const file = (await message.textContent())!.replace("Exported ", "");
  expect(await readdir(join(projectPath("Trip"), "exports"))).toEqual([file]);
  // The status bar shows the last export's file name (M51).
  await expect(page.getByTestId("last-export")).toHaveText(`Last export: ${file}`);
  await page.screenshot({ path: "test-results/export-done.png" });

  // [Download] saves it through the browser.
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download" }).click()]);
  expect(download.suggestedFilename()).toBe(file);
  const bytes = await readFile(await download.path());
  const image = sharp(bytes);
  const meta = await image.metadata();
  expect(meta).toMatchObject({ format: "jpeg", width: 7559, height: 5669, density: 300 });

  // Same layout as on screen: each frame's centre has its photo's colour.
  const frames = JSON.parse(await readFile(join(projectPath("Trip"), "layout.json"), "utf8")).frames as Frames;
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
  for (const [id, f] of Object.entries(frames)) {
    const x = Math.round((f.x + f.w / 2) * info.width);
    const y = Math.round((f.y + f.h / 2) * info.height);
    const at = (y * info.width + x) * info.channels;
    const expected = COLOURS[Number(id.match(/\d+/)![0]) - 1];
    for (let c = 0; c < 3; c++) expect(Math.abs(data[at + c] - expected[c])).toBeLessThan(12);
  }

  // Reload: the last export is still shown.
  await page.reload();
  await expect(page.getByTestId("last-export")).toHaveText(`Last export: ${file}`);
});
