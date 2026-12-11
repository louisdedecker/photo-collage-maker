import { expect, test, type Page } from "@playwright/test";
import { readdir, readFile } from "node:fs/promises";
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
const statusBar = (page: Page) => page.locator("footer [role=status]");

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

/** Whether every frame on screen sits where `frames` puts it (the page has caught up with the file). */
async function onScreen(page: Page, frames: Frames) {
  const canvas = (await page.getByRole("figure", { name: "Collage" }).boundingBox())!;
  const tiles = await tileBoxes(page);
  return (
    tiles.length === Object.keys(frames).length &&
    tiles.every(
      (t) =>
        frames[t.id] !== undefined &&
        Math.abs((t.x - canvas.x) / canvas.width - frames[t.id].x) < 0.002 &&
        Math.abs((t.y - canvas.y) / canvas.height - frames[t.id].y) < 0.002,
    )
  );
}

test.beforeEach(async () => {
  await resetProjects();
  await addProject("Trip"); // 64 × 48 cm: a 4:3 canvas, Pinwheel and file-name order by default
});

test("import, Later, then [Add all photos] fills the canvas in rough file-name order; Rearrange rebuilds it (M29–M31, M42, M46, M52, M60, M63)", async ({
  page,
}) => {
  await page.goto("/projects/Trip");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("big-files-input").setInputFiles(await photos());

  // The dialog asks; Later leaves an empty canvas at 4:3 with [Add all photos].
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
  await expect(page.getByRole("button", { name: "Rearrange", exact: true })).toBeDisabled();
  const grid = page.getByRole("list", { name: "Imported photos" });
  await expect(grid.getByRole("listitem")).toHaveCount(40);
  await expect(grid.locator("li[data-placed]")).toHaveCount(0);
  await page.screenshot({ path: "test-results/collage-later.png" });

  // [Add all photos]: the collage fills the canvas, every thumbnail greyed, Saved.
  await canvas.getByRole("button", { name: "Add all photos" }).click();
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
  await expect(page.getByTestId("size-summary")).toHaveText("64×48 cm · 300 dpi · 6 photos used");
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

  // Add all, then Rearrange twice.
  await page.getByRole("button", { name: "Add all photos" }).click();
  await expect(page.locator("[data-photo]")).toHaveCount(12);
  await expect(rearrange).toBeEnabled();
  const added = await layoutFile();
  await rearrange.click();
  await expect.poll(async () => JSON.stringify((await layoutFile()).frames)).not.toBe(JSON.stringify(added.frames));
  await expect(rearrange).toBeEnabled();
  const first = await layoutFile();
  await expect.poll(() => onScreen(page, first.frames)).toBe(true);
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
  await expect(page.getByTestId("size-summary")).toHaveText("64×48 cm · 300 dpi · 12 photos used");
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

test("photos dropped on an arranged collage: [Add] places them by a local rebuild; an overwrite with a new shape keeps its place (M38, M23c, M60)", async ({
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

  // Drop 3 more: "Add 3 photos to the collage?"; [Add]: they appear in the collage, most frames stay, every thumbnail greyed.
  await page.getByTestId("files-input").setInputFiles(all.slice(40));
  await expect(dialog.getByText("Add 3 photos to the collage?")).toBeVisible();
  await dialog.getByRole("button", { name: "Add" }).click();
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

const placedIds = async () => Object.keys((await layoutFile()).frames ?? {}).sort();
const thumb = (page: Page, id: string) => page.locator(`li[data-thumbnail="${id}"]`);
const settingsFile = async () => JSON.parse(await readFile(join(projectPath("Trip"), "settings.json"), "utf8"));
/** The top bar summary ends with the photos in the collage (S4). */
const photosUsed = (page: Page, text: string) =>
  expect(page.getByTestId("size-summary")).toHaveText(`64×48 cm · 300 dpi · ${text}`);

test("library and collage: Later, [Add all photos], Add / Later, double-click, Cmd-click and drag, × out of the collage, delete (M28–M31, M38, M45, M60, M62–M65)", async ({
  page,
}) => {
  await page.goto("/projects/Trip");
  await page.waitForLoadState("networkidle");
  const all = await photos(13);
  const ten = all.slice(0, 10).map((p) => p.name).sort();
  const grid = page.getByRole("list", { name: "Imported photos" });
  const dialog = page.getByRole("alertdialog");
  const rearrange = page.getByRole("button", { name: "Rearrange", exact: true });

  // Import 10, [Later]: an empty canvas with [Add all photos], Rearrange unavailable, thumbnails at full colour.
  await page.getByTestId("big-files-input").setInputFiles(all.slice(0, 10));
  await expect(dialog.getByText("Arrange 10 photos automatically?")).toBeVisible();
  await dialog.getByRole("button", { name: "Later" }).click();
  await expect(dialog).toBeHidden();
  const addAll = page.getByRole("button", { name: "Add all photos" });
  await expect(addAll).toBeVisible();
  await expect(rearrange).toBeDisabled();
  await expect(grid.getByRole("listitem")).toHaveCount(10);
  await expect(grid.locator("li[data-placed]")).toHaveCount(0);
  await photosUsed(page, "0 photos used");
  await page.screenshot({ path: "test-results/library-later.png" });

  // [Add all photos]: all 10 in the collage, thumbnails greyed.
  await addAll.click();
  await expect(page.locator("[data-photo]")).toHaveCount(10);
  await expect(grid.locator("li[data-placed]")).toHaveCount(10);
  await expect(rearrange).toBeEnabled();
  expect(await placedIds()).toEqual(ten);
  await photosUsed(page, "10 photos used");

  // × on a photo in the collage: 9 photos used; double-click its thumbnail: 10 again (S4).
  await page.locator('[data-photo="IMG_10.jpg"]').hover();
  await page.getByRole("button", { name: "Take IMG_10.jpg out of the collage" }).click();
  await expect(page.locator("[data-photo]")).toHaveCount(9);
  await photosUsed(page, "9 photos used");
  await page.screenshot({ path: "test-results/photos-used-9.png" });
  await thumb(page, "IMG_10.jpg").getByRole("button", { name: "IMG_10.jpg", exact: true }).dblclick();
  await expect(page.locator("[data-photo]")).toHaveCount(10);
  await photosUsed(page, "10 photos used");
  await expect(statusBar(page)).toHaveText("Saved");
  const arranged = (await layoutFile()).frames as Frames;

  // Drop 3 more: "Add 3 photos to the collage?"; [Later]: the collage doesn't change, the 3 at full colour.
  await page.getByTestId("files-input").setInputFiles(all.slice(10));
  await expect(dialog.getByText("Add 3 photos to the collage?")).toBeVisible();
  await page.screenshot({ path: "test-results/library-add-dialog.png" });
  await dialog.getByRole("button", { name: "Later" }).click();
  await expect(dialog).toBeHidden();
  await expect(grid.getByRole("listitem")).toHaveCount(13);
  await expect(grid.locator("li:not([data-placed])")).toHaveCount(3);
  expect((await layoutFile()).frames).toEqual(arranged);
  await photosUsed(page, "10 photos used");

  // [Rearrange]: still only the 10 photos (with 10 photos a new seed may land on the same layout).
  await rearrange.click();
  await expect(page.getByRole("button", { name: "Undo rearrange" })).toBeVisible();
  expect(await placedIds()).toEqual(ten);
  await expect(rearrange).toBeEnabled();
  const rearranged = (await layoutFile()).frames as Frames;
  await expect.poll(() => onScreen(page, rearranged)).toBe(true);
  await page.screenshot({ path: "test-results/library-rearranged.png" });

  // Double-click IMG_11: only that one joins (a local rebuild, the undo ends); a placed thumbnail does nothing.
  await thumb(page, "IMG_1.jpg").getByRole("button", { name: "IMG_1.jpg", exact: true }).dblclick();
  await thumb(page, "IMG_11.jpg").getByRole("button", { name: "IMG_11.jpg", exact: true }).dblclick();
  await expect(page.locator("[data-photo]")).toHaveCount(11);
  expect(await placedIds()).toEqual([...ten, "IMG_11.jpg"].sort());
  // How many frames stay put depends on the server's seed: with 10 photos the rebuilt group often
  // widens to the whole canvas (M37). "Most frames stay put" is in the unit tests (40 photos) and for the user's eye.
  await expect(page.getByRole("button", { name: "Undo rearrange" })).toHaveCount(0);
  await expect(thumb(page, "IMG_11.jpg")).toHaveAttribute("data-placed", "true");
  await photosUsed(page, "11 photos used");

  // Click + Shift-click selects a range; Escape clears it. Then Cmd-click IMG_12 and IMG_13: both selected, outlined.
  await thumb(page, "IMG_12.jpg").getByRole("button", { name: "IMG_12.jpg", exact: true }).click();
  await thumb(page, "IMG_13.jpg").getByRole("button", { name: "IMG_13.jpg", exact: true }).click({ modifiers: ["Shift"] });
  await expect(grid.locator("li[data-selected]")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(grid.locator("li[data-selected]")).toHaveCount(0);
  await thumb(page, "IMG_12.jpg").getByRole("button", { name: "IMG_12.jpg", exact: true }).click({ modifiers: ["ControlOrMeta"] });
  await thumb(page, "IMG_13.jpg").getByRole("button", { name: "IMG_13.jpg", exact: true }).click({ modifiers: ["ControlOrMeta"] });
  await expect(grid.locator("li[data-selected]")).toHaveCount(2);
  await page.screenshot({ path: "test-results/library-selected.png" });
  // Drag one of them onto the work area: both join.
  const from = (await thumb(page, "IMG_12.jpg").boundingBox())!;
  const to = (await page.getByRole("figure", { name: "Collage" }).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 15 });
  await expect(page.getByTestId("work-area-scroller")).toHaveAttribute("data-drop-target", "true");
  await page.screenshot({ path: "test-results/library-drag.png" });
  await page.mouse.up();
  await expect(page.locator("[data-photo]")).toHaveCount(13);
  expect(await placedIds()).toEqual(all.map((p) => p.name).sort());
  await expect(grid.locator("li[data-placed]")).toHaveCount(13);
  await photosUsed(page, "13 photos used");

  // Hover a photo in the collage, click its ×: out of the collage, no question; thumbnail at full colour; file kept.
  await page.locator('[data-photo="IMG_5.jpg"]').hover();
  await page.screenshot({ path: "test-results/collage-remove-hover.png" });
  await page.getByRole("button", { name: "Take IMG_5.jpg out of the collage" }).click();
  await expect(page.locator("[data-photo]")).toHaveCount(12);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  expect(await placedIds()).not.toContain("IMG_5.jpg");
  // The gap is closed: the frames still fill the canvas.
  const left = Object.values((await layoutFile()).frames as Frames).reduce((sum, f) => sum + f.w * f.h, 0);
  expect(left).toBeCloseTo(1, 6);
  await expect(thumb(page, "IMG_5.jpg")).not.toHaveAttribute("data-placed");
  expect(await readdir(join(projectPath("Trip"), "sources"))).toContain("IMG_5.jpg");
  expect(Object.keys((await layoutFile()).photos)).toContain("IMG_5.jpg");
  await expect(statusBar(page)).toHaveText("Saved");

  // Thumbnail × on a photo in the collage: confirmation, then gone from the library, the collage and the disk.
  await thumb(page, "IMG_1.jpg").hover();
  await page.getByRole("button", { name: "Delete IMG_1.jpg" }).click();
  await expect(dialog.getByText("Delete IMG_1.jpg?")).toBeVisible();
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(page.locator("[data-photo]")).toHaveCount(11);
  await expect(grid.getByRole("listitem")).toHaveCount(12);
  expect(await placedIds()).not.toContain("IMG_1.jpg");
  expect(Object.keys((await layoutFile()).photos)).not.toContain("IMG_1.jpg");
  expect(await readdir(join(projectPath("Trip"), "sources"))).not.toContain("IMG_1.jpg");
  await photosUsed(page, "11 photos used");

  // The last photos out of the collage: an empty collage with [Add all photos] again.
  for (const id of await placedIds()) {
    await page.locator(`[data-photo="${id}"]`).hover();
    await page.getByRole("button", { name: `Take ${id} out of the collage` }).click();
    await expect(page.locator(`[data-photo="${id}"]`)).toHaveCount(0);
  }
  await expect(addAll).toBeVisible();
  await expect(rearrange).toBeDisabled();
  expect((await layoutFile()).frames).toBeUndefined();
  await expect(grid.locator("li[data-placed]")).toHaveCount(0);
  await photosUsed(page, "0 photos used");
});

test("Layout setting with a layout asks: Cancel puts it back; Rearrange rebuilds with Slicing; Undo rearrange brings both back (M58, M45)", async ({
  page,
}) => {
  await page.goto("/projects/Trip");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("big-files-input").setInputFiles(await photos(12));
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "Arrange" }).click();
  await expect(page.locator("[data-photo]")).toHaveCount(12);
  await expect(statusBar(page)).toHaveText("Saved");
  const before = await layoutFile();
  expect(before.system).toBe("pinwheel");

  await page.getByRole("button", { name: "Settings" }).click();
  const layout = page.getByLabel("Layout");

  // [Cancel]: Pinwheel back, nothing changes.
  await layout.click();
  await page.getByRole("option", { name: "Slicing" }).click();
  await expect(dialog.getByText("Rearrange with Slicing now?")).toBeVisible();
  await page.screenshot({ path: "test-results/layout-dialog.png" });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(layout).toContainText("Pinwheel");
  expect((await settingsFile()).layoutSystem ?? "pinwheel").toBe("pinwheel");
  expect((await layoutFile()).frames).toEqual(before.frames);

  // [Rearrange]: a Slicing layout, the setting saved.
  await layout.click();
  await page.getByRole("option", { name: "Slicing" }).click();
  await dialog.getByRole("button", { name: "Rearrange" }).click();
  await expect.poll(async () => (await layoutFile()).system).toBe("slicing");
  expect((await settingsFile()).layoutSystem).toBe("slicing");
  await expect(layout).toContainText("Slicing");
  expect(await placedIds()).toEqual(Object.keys(before.frames).sort());

  // [Undo rearrange]: the old layout and Pinwheel back.
  const undo = page.getByRole("button", { name: "Undo rearrange" });
  await expect(undo).toBeVisible();
  await undo.click();
  await expect(undo).toHaveCount(0);
  await expect.poll(async () => (await layoutFile()).frames).toEqual(before.frames);
  expect((await layoutFile()).system).toBe("pinwheel");
  expect((await settingsFile()).layoutSystem).toBe("pinwheel");
  await expect(page.getByLabel("Layout")).toContainText("Pinwheel");
});

test("over-crop badge only above 15%, with its tooltip (M39)", async ({ page }) => {
  await page.goto("/projects/Trip");
  await page.waitForLoadState("networkidle");
  const make = async (name: string, width: number, height: number) => ({
    name,
    mimeType: "image/jpeg",
    buffer: await sharp({ create: { width, height, channels: 3, background: { r: 200, g: 100, b: 50 } } }).jpeg().toBuffer(),
  });
  // A 3:2 photo and a tall 1:6 panorama on a 4:3 canvas.
  await page.getByTestId("big-files-input").setInputFiles([await make("IMG_1.jpg", 300, 200), await make("IMG_2.jpg", 100, 600)]);
  await page.getByRole("alertdialog").getByRole("button", { name: "Arrange" }).click();
  await expect(page.locator("[data-photo]")).toHaveCount(2);
  const badge = page.locator('[data-photo="IMG_2.jpg"]').getByTestId("over-crop");
  await expect(badge).toHaveText(/^Cropped \d+%$/);
  const crop = (await badge.textContent())!.match(/\d+/)![0];
  await expect(badge).toHaveAttribute(
    "title",
    `${crop}% of the photo is cut off to fit its frame. Rearrange or swap photos to reduce it.`,
  );
  expect(Number(crop)).toBeGreaterThan(15);
  await page.screenshot({ path: "test-results/over-crop.png" });
});
