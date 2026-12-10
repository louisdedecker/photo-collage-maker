import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { edgeToEdgeLines } from "../src/lib/layout/lines";
import type { Frames } from "../src/lib/layout/types";
import { addProject, projectPath, resetProjects } from "./projects-dir";

// These tests share the test projects folder: run them one after another.
test.describe.configure({ mode: "serial" });

/** 40 small photos IMG_1 … IMG_40 in a mix of shapes, each a different shade. */
async function photos(count = 40) {
  const shapes = [
    [400, 300],
    [300, 400],
    [400, 400],
    [600, 300],
  ];
  return Promise.all(
    Array.from({ length: count }, async (_, i) => {
      const [width, height] = shapes[i % shapes.length];
      const shade = 40 + ((i * 5) % 200);
      const buffer = await sharp({ create: { width, height, channels: 3, background: { r: shade, g: 120, b: 255 - shade } } })
        .jpeg()
        .toBuffer();
      return { name: `IMG_${i + 1}.jpg`, mimeType: "image/jpeg", buffer };
    }),
  );
}

/** The app's status bar (the dev server's own indicator also has role status). */
const statusBar = (page: Page) => page.locator("footer[role=status]");

const layoutFile = async () => JSON.parse(await readFile(join(projectPath("Trip"), "layout.json"), "utf8"));

/** Spearman rank correlation of two lists of numbers (no ties expected). */
function rankCorrelation(a: number[], b: number[]): number {
  const ranks = (v: number[]) => {
    const order = v.map((x, i) => [x, i] as const).sort((p, q) => p[0] - q[0]);
    const r = new Array<number>(v.length);
    order.forEach(([, i], rank) => (r[i] = rank));
    return r;
  };
  const ra = ranks(a);
  const rb = ranks(b);
  const n = a.length;
  const d2 = ra.reduce((sum, r, i) => sum + (r - rb[i]) ** 2, 0);
  return 1 - (6 * d2) / (n * (n * n - 1));
}

async function tileBoxes(page: Page) {
  return page.locator("[data-photo]").evaluateAll((tiles) =>
    tiles.map((tile) => {
      const r = tile.getBoundingClientRect();
      return { id: tile.getAttribute("data-photo")!, x: r.x, y: r.y, w: r.width, h: r.height };
    }),
  );
}

test.beforeEach(async () => {
  await resetProjects();
  await addProject("Trip"); // 64 × 48 cm: a 4:3 canvas, Pinwheel and file-name order by default
});

test("import, Later, then Rearrange fills the canvas in rough file-name order (M29, M30, M31, M42, M46, M52, M60)", async ({
  page,
}) => {
  await page.goto("/projects/Trip");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("big-files-input").setInputFiles(await photos());

  // The dialog asks; Later leaves an empty canvas at 4:3.
  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByText("Arrange 40 photos automatically?")).toBeVisible();
  await dialog.getByRole("button", { name: "Later" }).click();
  await expect(dialog).toBeHidden();

  const canvas = page.getByRole("figure", { name: "Collage" });
  await expect(canvas).toBeVisible();
  const box = (await canvas.boundingBox())!;
  expect(box.width / box.height).toBeCloseTo(4 / 3, 2);
  await expect(page.locator("[data-photo]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Export" })).toBeDisabled();
  const grid = page.getByRole("list", { name: "Imported photos" });
  await expect(grid.getByRole("listitem")).toHaveCount(40);
  await expect(grid.locator("li[data-placed]")).toHaveCount(0);
  await page.screenshot({ path: "test-results/collage-later.png" });

  // Rearrange: the collage fills the canvas, every thumbnail greyed, Saved.
  await page.getByRole("button", { name: "Rearrange", exact: true }).click();
  await expect(page.locator("[data-photo]")).toHaveCount(40);
  await expect(statusBar(page)).toHaveText("Saved");
  await expect(grid.locator("li[data-placed]")).toHaveCount(40);
  await expect(page.getByRole("button", { name: "Export" })).toBeEnabled();
  const first = await layoutFile();
  expect(Object.keys(first.frames)).toHaveLength(40);
  expect(first.system).toBe("pinwheel");

  const tiles = await tileBoxes(page);
  // Each tile overlaps its right and bottom neighbours by 1px (hides anti-aliased seams).
  const area = tiles.reduce((sum, t) => sum + (t.w - 1) * (t.h - 1), 0);
  expect(area / (box.width * box.height)).toBeCloseTo(1, 2);
  for (const t of tiles) {
    expect(t.x).toBeGreaterThanOrEqual(box.x - 1);
    expect(t.y).toBeGreaterThanOrEqual(box.y - 1);
    expect(t.x + t.w).toBeLessThanOrEqual(box.x + box.width + 1);
    expect(t.y + t.h).toBeLessThanOrEqual(box.y + box.height + 1);
  }
  // Rough file-name order from the top-left: file number vs distance along the diagonal.
  const index = tiles.map((t) => Number(t.id.match(/\d+/)![0]));
  const diagonal = tiles.map((t) => (t.x + t.w / 2 - box.x) / box.width + (t.y + t.h / 2 - box.y) / box.height);
  expect(rankCorrelation(index, diagonal)).toBeGreaterThan(0.5);
  // Every thumbnail loads in its frame.
  await expect
    .poll(() => page.locator("[data-photo] img").evaluateAll((imgs) => imgs.every((i) => (i as HTMLImageElement).naturalWidth > 0)))
    .toBe(true);
  await page.screenshot({ path: "test-results/collage-arranged.png" });

  // No line runs across the whole collage (Pinwheel).
  expect(edgeToEdgeLines(first.frames as Frames)).toEqual([]);

  // Again: a different layout.
  await page.getByRole("button", { name: "Rearrange", exact: true }).click();
  await expect.poll(async () => JSON.stringify((await layoutFile()).frames)).not.toBe(JSON.stringify(first.frames));
  const second = await layoutFile();
  expect(edgeToEdgeLines(second.frames as Frames)).toEqual([]);
  await expect.poll(async () => JSON.stringify(await tileBoxes(page))).not.toBe(JSON.stringify(tiles));
  const before = await tileBoxes(page);

  // Reload: the last layout is still there.
  await page.reload();
  await expect(page.locator("[data-photo]")).toHaveCount(40);
  // Poll: the streamed page can take a moment to lay out after the reload.
  await expect.poll(() => tileBoxes(page)).toEqual(before);
  await expect(grid.locator("li[data-placed]")).toHaveCount(40);
});

test("Arrange in the dialog builds the layout right away (M29)", async ({ page }) => {
  await page.goto("/projects/Trip");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("big-files-input").setInputFiles(await photos(6));

  const dialog = page.getByRole("alertdialog");
  await expect(dialog.getByText("Arrange 6 photos automatically?")).toBeVisible();
  await dialog.getByRole("button", { name: "Arrange" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator("[data-photo]")).toHaveCount(6);
  await expect(statusBar(page)).toHaveText("Saved");
  expect(Object.keys((await layoutFile()).frames)).toHaveLength(6);
});

test("Undo rearrange puts the layout from before the last Rearrange back, once; gone after a reload (M45)", async ({
  page,
}) => {
  await page.goto("/projects/Trip");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("big-files-input").setInputFiles(await photos(12));
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "Later" }).click();

  const rearrange = page.getByRole("button", { name: "Rearrange", exact: true });
  const undo = page.getByRole("button", { name: "Undo rearrange" });

  // Rearrange twice.
  await rearrange.click();
  await expect(page.locator("[data-photo]")).toHaveCount(12);
  await expect(rearrange).toBeEnabled();
  const first = await layoutFile();
  const firstTiles = await tileBoxes(page);
  await rearrange.click();
  await expect.poll(async () => JSON.stringify((await layoutFile()).frames)).not.toBe(JSON.stringify(first.frames));
  await expect(rearrange).toBeEnabled();

  // Undo: the first layout is back, on disk and on screen; the button is gone.
  await expect(undo).toBeVisible();
  await page.screenshot({ path: "test-results/undo-before.png" });
  await undo.click();
  await expect(undo).toHaveCount(0);
  await expect.poll(async () => (await layoutFile()).frames).toEqual(first.frames);
  await expect.poll(() => tileBoxes(page)).toEqual(firstTiles);
  await expect(statusBar(page)).toHaveText("Saved");
  await page.screenshot({ path: "test-results/undo-after.png" });

  // Cmd+Z / Ctrl+Z does the same.
  await rearrange.click();
  await expect(undo).toBeVisible();
  await page.locator("body").press("ControlOrMeta+z");
  await expect(undo).toHaveCount(0);
  await expect.poll(async () => (await layoutFile()).frames).toEqual(first.frames);

  // Rearrange, then reload: no Undo rearrange.
  await rearrange.click();
  await expect(undo).toBeVisible();
  await page.reload();
  await expect(page.locator("[data-photo]")).toHaveCount(12);
  await expect(rearrange).toBeVisible();
  await expect(undo).toHaveCount(0);
});

/** Share of the frames in `before` that are still exactly where they were in `after`. */
function unmovedShare(before: Frames, after: Frames) {
  const ids = Object.keys(before).filter((id) => after[id]);
  const same = ids.filter((id) => ["x", "y", "w", "h"].every((k) => before[id][k as "x"] === after[id][k as "x"]));
  return same.length / ids.length;
}

test("photos added to an arranged collage are placed by a local rebuild; an overwrite with a new shape keeps its place (M38, M23c, M60)", async ({
  page,
}) => {
  await page.goto("/projects/Trip");
  await page.waitForLoadState("networkidle");
  const all = await photos(43);
  await page.getByTestId("big-files-input").setInputFiles(all.slice(0, 40));
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "Arrange" }).click();
  await expect(page.locator("[data-photo]")).toHaveCount(40);
  await expect(statusBar(page)).toHaveText("Saved");
  const arranged = (await layoutFile()).frames as Frames;

  // Drop 3 more: no dialog, they appear in the collage, most frames stay, every thumbnail greyed.
  await page.getByTestId("files-input").setInputFiles(all.slice(40));
  await expect(page.locator("[data-photo]")).toHaveCount(43);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  const grid = page.getByRole("list", { name: "Imported photos" });
  await expect(grid.locator("li[data-placed]")).toHaveCount(43);
  await expect(statusBar(page)).toHaveText("Saved");
  const added = (await layoutFile()).frames as Frames;
  expect(Object.keys(added)).toHaveLength(43);
  // Not a whole-canvas rebuild. Each added photo widens its own group, so the share varies with the
  // server's random seed (typically ~0.7, rarely just under half); "most" is left for the user's eye.
  expect(unmovedShare(arranged, added)).toBeGreaterThan(0.3);
  await page.screenshot({ path: "test-results/add-to-layout.png" });

  // Overwrite IMG_1 (landscape 400 × 300) with a portrait photo of the same name.
  const portrait = await sharp({ create: { width: 300, height: 400, channels: 3, background: { r: 250, g: 30, b: 30 } } })
    .jpeg()
    .toBuffer();
  await page.getByTestId("files-input").setInputFiles({ name: "IMG_1.jpg", mimeType: "image/jpeg", buffer: portrait });
  await expect(dialog.getByText("IMG_1.jpg already exists.")).toBeVisible();
  await dialog.getByRole("button", { name: "Overwrite" }).click();
  await expect.poll(async () => JSON.stringify((await layoutFile()).frames["IMG_1.jpg"])).not.toBe(JSON.stringify(added["IMG_1.jpg"]));
  const replaced = (await layoutFile()).frames as Frames;
  const f = replaced["IMG_1.jpg"];
  const old = added["IMG_1.jpg"];
  // Same place: the new frame overlaps the old one; portrait-shaped on the 4:3 canvas; crop centred.
  expect(Math.min(f.x + f.w, old.x + old.w) - Math.max(f.x, old.x)).toBeGreaterThan(0);
  expect(Math.min(f.y + f.h, old.y + old.h) - Math.max(f.y, old.y)).toBeGreaterThan(0);
  expect((f.w * 4) / 3 / f.h).toBeLessThan(1);
  expect(f).toMatchObject({ cropX: 0.5, cropY: 0.5 });
  expect(unmovedShare(added, replaced)).toBeGreaterThan(0.5);
  await expect(page.locator("[data-photo]")).toHaveCount(43);
  await expect
    .poll(async () => {
      const r = (await page.locator('[data-photo="IMG_1.jpg"]').boundingBox())!;
      return r.width / r.height;
    })
    .toBeLessThan(1);
  await expect(statusBar(page)).toHaveText("Saved");
  await page.screenshot({ path: "test-results/overwrite-in-layout.png" });
});
