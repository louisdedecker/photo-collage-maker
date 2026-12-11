import { expect, test, type Locator, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import type { Frames } from "../src/lib/layout/types";
import { addProject, projectPath, resetProjects } from "./projects-dir";

/** Photos of the given sizes, IMG_1 … IMG_n. */
async function photos(sizes: readonly (readonly [number, number])[]) {
  return Promise.all(
    sizes.map(async ([width, height], i) => {
      const shade = 40 + ((i * 17) % 200);
      const buffer = await sharp({ create: { width, height, channels: 3, background: { r: shade, g: 120, b: 255 - shade } } })
        .jpeg()
        .toBuffer();
      return { name: `IMG_${i + 1}.jpg`, mimeType: "image/jpeg", buffer };
    }),
  );
}

/** A 6:1 panorama and a portrait on a 4:3 canvas: no layout fits them without a big crop. */
const PANORAMA_AND_PORTRAIT = [
  [1200, 200],
  [400, 600],
] as const;

const statusBar = (page: Page) => page.locator("footer [role=status]");
const layoutFile = async () => JSON.parse(await readFile(join(projectPath("Trip"), "layout.json"), "utf8"));

/** The photo's visible image (inside the frame) and the frame, on screen. */
async function boxes(tile: Locator) {
  const frame = (await tile.boundingBox({ timeout: 5000 }))!;
  const image = (await tile.getByRole("img", { name: (await tile.getAttribute("data-photo"))! }).boundingBox({ timeout: 5000 }))!;
  return { frame, image };
}

/** The image covers the frame: no gap on any side (1 px for the frame's extra pixel and rounding). */
function covers({ frame, image }: Awaited<ReturnType<typeof boxes>>) {
  return (
    image.x <= frame.x + 1 &&
    image.y <= frame.y + 1 &&
    image.x + image.width >= frame.x + frame.width - 1 &&
    image.y + image.height >= frame.y + frame.height - 1
  );
}

test.beforeEach(async () => {
  await resetProjects();
  await addProject("Trip"); // 4:3 canvas, Pinwheel
});

test("double-click a photo, drag it inside its frame (no gap), Enter: saved; reload: the crop is kept (M40, M41, M46)", async ({
  page,
}) => {
  await page.goto("/projects/Trip");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("big-files-input").setInputFiles(await photos(PANORAMA_AND_PORTRAIT));
  await page.getByRole("alertdialog").getByRole("button", { name: "Arrange" }).click();
  await expect(page.locator("[data-photo]")).toHaveCount(2);
  await expect(statusBar(page)).toHaveText("Saved");

  // The photo that sticks out of its frame the most, and the side it sticks out on.
  const before = (await layoutFile()).frames as Frames;
  const overflow = await page.locator("[data-photo]").evaluateAll((els) =>
    els.flatMap((el) => {
      const img = el.querySelector("img")!.getBoundingClientRect();
      const frame = el.getBoundingClientRect();
      const id = el.getAttribute("data-photo")!;
      return [
        { id, axis: "x" as const, extra: img.width - frame.width },
        { id, axis: "y" as const, extra: img.height - frame.height },
      ];
    }),
  );
  const { id, axis, extra } = overflow.sort((a, b) => b.extra - a.extra)[0];
  expect(extra).toBeGreaterThan(10);
  const crop = axis === "x" ? "cropX" : "cropY";
  expect(before[id][crop]).toBe(0.5);
  const tile = page.locator(`[data-photo="${id}"]`);
  /** How far the photo's near edge (left or top) is from the frame's. */
  const nearGap = ({ frame, image }: Awaited<ReturnType<typeof boxes>>) =>
    Math.abs(axis === "x" ? image.x - frame.x : image.y - frame.y);

  // Double-click: crop mode, the whole photo shows faded outside the frame.
  await tile.dblclick();
  await expect(tile).toHaveAttribute("data-crop-mode", "true");
  const full = tile.getByTestId("crop-full");
  await expect(full).toBeVisible();
  const start = await boxes(tile);
  const fullBox = (await full.boundingBox())!;
  expect(axis === "x" ? fullBox.width : fullBox.height).toBeGreaterThan((axis === "x" ? start.frame.width : start.frame.height) + 10);
  await page.screenshot({ path: "test-results/crop-mode.png" });

  // Drag far right / down (and a bit the other way): the photo stops with its near edge on the frame's.
  const { frame } = start;
  const [cx, cy] = [frame.x + frame.width / 2, frame.y + frame.height / 2];
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(axis === "x" ? cx + frame.width * 3 : cx + 40, axis === "y" ? cy + frame.height * 3 : cy + 40, {
    steps: 10,
  });
  const dragged = await boxes(tile);
  expect(covers(dragged)).toBe(true);
  expect(nearGap(dragged)).toBeLessThan(1);
  await page.screenshot({ path: "test-results/crop-dragged.png" });
  await page.mouse.up();
  await expect(statusBar(page)).toHaveText("Saved");

  // Enter: crop mode ends; the crop is saved in layout.json, nothing else changed.
  await page.keyboard.press("Enter");
  await expect(tile).not.toHaveAttribute("data-crop-mode");
  await expect(full).toHaveCount(0);
  await expect.poll(async () => ((await layoutFile()).frames as Frames)[id][crop]).toBe(0);
  const after = (await layoutFile()).frames as Frames;
  expect(after).toEqual({ ...before, [id]: { ...before[id], cropX: after[id].cropX, cropY: after[id].cropY } });
  const shown = await boxes(tile);
  expect(covers(shown)).toBe(true);
  expect(nearGap(shown)).toBeLessThan(1);
  await page.screenshot({ path: "test-results/crop-after.png" });

  // Reload: the crop is kept.
  await page.reload();
  await expect(page.locator("[data-photo]")).toHaveCount(2);
  expect((await layoutFile()).frames).toEqual(after);
  const reloadedTile = page.locator(`[data-photo="${id}"]`);
  await expect(reloadedTile.getByRole("img", { name: id })).toBeVisible();
  await expect
    .poll(async () => {
      const reloaded = await boxes(reloadedTile);
      return covers(reloaded) && nearGap(reloaded) < 1;
    })
    .toBe(true);
});

test("a click outside the photo ends crop mode (M40)", async ({ page }) => {
  await page.goto("/projects/Trip");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("big-files-input").setInputFiles(await photos(PANORAMA_AND_PORTRAIT));
  await page.getByRole("alertdialog").getByRole("button", { name: "Arrange" }).click();
  await expect(page.locator("[data-photo]")).toHaveCount(2);

  const tile = page.locator('[data-photo="IMG_1.jpg"]');
  await tile.dblclick();
  await expect(tile).toHaveAttribute("data-crop-mode", "true");
  // On the white margin around the collage.
  const canvas = (await page.getByRole("figure", { name: "Collage" }).boundingBox())!;
  await page.mouse.click(canvas.x + canvas.width / 2, canvas.y + canvas.height + 15);
  await expect(tile).not.toHaveAttribute("data-crop-mode");
});
