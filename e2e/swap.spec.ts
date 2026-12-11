import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import type { Frame, Frames } from "../src/lib/layout/types";
import { addProject, projectPath, resetProjects } from "./projects-dir";

/** 40 small photos IMG_1 … IMG_40: odd ones landscape (400 × 300), even ones portrait (300 × 400). */
async function photos(count = 40) {
  return Promise.all(
    Array.from({ length: count }, async (_, i) => {
      const [width, height] = i % 2 === 0 ? [400, 300] : [300, 400];
      const shade = 40 + ((i * 11) % 200);
      const buffer = await sharp({ create: { width, height, channels: 3, background: { r: shade, g: 120, b: 255 - shade } } })
        .jpeg()
        .toBuffer();
      return { name: `IMG_${i + 1}.jpg`, mimeType: "image/jpeg", buffer };
    }),
  );
}

const statusBar = (page: Page) => page.locator("footer [role=status]");
const layoutFile = async () => JSON.parse(await readFile(join(projectPath("Trip"), "layout.json"), "utf8"));
const centre = (f: Frame) => ({ x: f.x + f.w / 2, y: f.y + f.h / 2 });
const distance = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.hypot(p.x - q.x, p.y - q.y);

test.beforeEach(async () => {
  await resetProjects();
  await addProject("Trip"); // 4:3 canvas, Pinwheel
});

test("drag a portrait photo onto a landscape one: blue outline, then the two swap places, saved (M36, M37, M46)", async ({
  page,
}) => {
  await page.goto("/projects/Trip");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("big-files-input").setInputFiles(await photos());
  await page.getByRole("alertdialog").getByRole("button", { name: "Arrange" }).click();
  await expect(page.locator("[data-photo]")).toHaveCount(40);
  await expect(statusBar(page)).toHaveText("Saved");
  const before = (await layoutFile()).frames as Frames;

  // The portrait IMG_2 onto the closest landscape photo.
  const a = "IMG_2.jpg";
  const b = Object.keys(before)
    .filter((id) => Number(id.match(/\d+/)![0]) % 2 === 1)
    .sort((p, q) => distance(centre(before[p]), centre(before[a])) - distance(centre(before[q]), centre(before[a])))[0];
  const from = (await page.locator(`[data-photo="${a}"]`).boundingBox())!;
  const to = (await page.locator(`[data-photo="${b}"]`).boundingBox())!;

  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 15 });
  // Hovering the target: a blue outline on it, and only on it.
  await expect(page.locator(`[data-photo="${b}"][data-drop-target]`)).toHaveCount(1);
  await expect(page.locator("[data-drop-target]")).toHaveCount(1);
  await page.screenshot({ path: "test-results/swap-hover.png" });
  await page.mouse.up();

  // Saved: each photo moved towards the other's old place. How much of the rest stays depends on
  // the server's random seed (the group widens while a photo would be over-cropped, M37): checked
  // in the unit tests, and by the user's eye.
  await expect.poll(async () => JSON.stringify((await layoutFile()).frames)).not.toBe(JSON.stringify(before));
  await expect(statusBar(page)).toHaveText("Saved");
  await expect(page.locator("[data-drop-target]")).toHaveCount(0);
  const after = (await layoutFile()).frames as Frames;
  expect(Object.keys(after).sort()).toEqual(Object.keys(before).sort());
  expect(distance(centre(after[a]), centre(before[b]))).toBeLessThan(distance(centre(after[a]), centre(before[a])));
  expect(distance(centre(after[b]), centre(before[a]))).toBeLessThan(distance(centre(after[b]), centre(before[b])));

  // On screen too, once every frame has glided to its place: the collage is whole again.
  await expect
    .poll(async () => {
      const canvas = (await page.getByRole("figure", { name: "Collage" }).boundingBox())!;
      const tiles = await page.locator("[data-photo]").evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return { id: el.getAttribute("data-photo")!, x: r.x, y: r.y };
        }),
      );
      return tiles.every(
        (t) =>
          Math.abs((t.x - canvas.x) / canvas.width - after[t.id].x) < 0.002 &&
          Math.abs((t.y - canvas.y) / canvas.height - after[t.id].y) < 0.002,
      );
    })
    .toBe(true);
  await page.screenshot({ path: "test-results/swap-after.png" });

  // Reload: the swap is kept.
  await page.reload();
  await expect(page.locator("[data-photo]")).toHaveCount(40);
  expect((await layoutFile()).frames).toEqual(after);
});
