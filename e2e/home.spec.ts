import { expect, test } from "@playwright/test";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { addProject, E2E_REPOSITORY_URL, listProjectFolders, projectPath, resetProjects } from "./projects-dir";

// These tests share the test projects folder: run them one after another.
test.describe.configure({ mode: "serial" });

test.beforeEach(async () => {
  await resetProjects();
});

test("with no projects, the home screen shows 'No projects yet' (M54)", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("No projects yet")).toBeVisible();
  await expect(page.getByRole("button", { name: "New collage" })).toHaveCount(2);
});

test("projects on disk are listed newest first and open the project screen (M1)", async ({ page }) => {
  await addProject("Older", 100);
  await addProject("Newer", 0);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Photo Collage Maker" })).toBeVisible();
  const rows = page.getByRole("list", { name: "Projects" }).getByRole("listitem");
  await expect(rows).toHaveText(["Newer", "Older"]);

  await page.getByRole("link", { name: "Older" }).click();
  await expect(page).toHaveURL(/\/projects\/Older$/);
});

test("the footer shows the app version from package.json on the home and project screens (M67)", async ({ page }) => {
  const { version } = JSON.parse(await readFile("package.json", "utf8")) as { version: string };
  await addProject("Summer");
  await page.goto("/");
  await expect(page.getByTestId("app-version")).toHaveText(`v${version}`);

  await page.getByRole("link", { name: "Summer" }).click();
  await expect(page).toHaveURL(/\/projects\/Summer$/);
  await expect(page.getByTestId("app-version").filter({ visible: true })).toHaveText(`v${version}`);
});

test("the footer links to the source code (REPOSITORY_URL), in a new tab", async ({ page }) => {
  await page.goto("/");
  const link = page.getByRole("link", { name: "Source code" });
  await expect(link).toHaveAttribute("href", E2E_REPOSITORY_URL);
  await expect(link).toHaveAttribute("target", "_blank");
});

test("rename shows name rule errors, then renames the folder (M3, M4)", async ({ page }) => {
  await addProject("Summer");
  await addProject("Winter", 10);
  await page.goto("/");

  await page.getByRole("button", { name: "Actions for Summer" }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  const dialog = page.getByRole("dialog", { name: "Rename project" });
  const field = dialog.getByLabel("New name");
  await expect(field).toHaveValue("Summer");

  await field.fill("a/b");
  await dialog.getByRole("button", { name: "Rename" }).click();
  await expect(dialog.getByRole("alert")).toHaveText(/can’t contain \/ \\ : \* \? " < > \|/);
  await expect(field).toHaveAttribute("aria-invalid", "true");

  await field.fill("winter");
  await dialog.getByRole("button", { name: "Rename" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("A project with this name already exists.");

  await field.fill("");
  await dialog.getByRole("button", { name: "Rename" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Enter a name.");

  await field.fill("Summer 2026");
  await dialog.getByRole("button", { name: "Rename" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("link", { name: "Summer 2026" })).toBeVisible();
  expect(await listProjectFolders()).toEqual(["Summer 2026", "Winter"]);
});

test("delete asks first, then removes the row and the folder (M6)", async ({ page }) => {
  await addProject("Keep", 10);
  await addProject("Remove");
  await page.goto("/");

  await page.getByRole("button", { name: "Actions for Remove" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Delete “Remove”?" });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  expect(await listProjectFolders()).toEqual(["Keep", "Remove"]);

  await page.getByRole("button", { name: "Actions for Remove" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("link", { name: "Remove" })).toBeHidden();
  await expect(page.getByRole("link", { name: "Keep" })).toBeVisible();
  expect(await listProjectFolders()).toEqual(["Keep"]);
});

test("New collage: name rules, then Create makes the folder and opens the project (M2, M3)", async ({ page }) => {
  await addProject("Summer");
  await page.goto("/");
  await page.getByRole("button", { name: "New collage" }).click();
  const dialog = page.getByRole("dialog", { name: "New collage" });
  const name = dialog.getByLabel("Name");
  const create = dialog.getByRole("button", { name: "Create" });

  await expect(dialog.getByLabel("Width")).toHaveValue("42");
  await expect(dialog.getByLabel("Height")).toHaveValue("29.7");
  await expect(dialog.getByLabel("Unit")).toContainText("cm");
  await expect(dialog.getByLabel("DPI")).toHaveValue("300");
  await expect(dialog.getByLabel("Layout")).toContainText("Pinwheel");
  await expect(dialog.getByLabel("Order")).toContainText("By file name");
  await expect(dialog.getByText("4,961 × 3,508 px export")).toBeVisible();

  await create.click();
  await expect(dialog.getByRole("alert")).toHaveText("Enter a name.");
  await expect(name).toHaveAttribute("aria-invalid", "true");

  await name.fill("summer");
  await create.click();
  await expect(dialog.getByRole("alert")).toHaveText("A project with this name already exists.");
  expect(await listProjectFolders()).toEqual(["Summer"]);

  await name.fill("Test");
  await create.click();
  await expect(page).toHaveURL(/\/projects\/Test$/);
  await expect(page.getByRole("heading", { name: "Test" })).toBeVisible();
  expect(await listProjectFolders()).toEqual(["Summer", "Test"]);
  expect((await readdir(projectPath("Test"))).sort()).toEqual(["exports", "settings.json", "sources", "thumbnails"]);
  for (const folder of ["exports", "sources", "thumbnails"]) {
    expect(await readdir(join(projectPath("Test"), folder))).toEqual([]);
  }
  const settings = JSON.parse(await readFile(join(projectPath("Test"), "settings.json"), "utf8"));
  expect(settings).toEqual({
    name: "Test",
    width: 42,
    height: 29.7,
    unit: "cm",
    dpi: 300,
    layoutSystem: "pinwheel",
    order: "filename",
  });
});

test("New collage: back to the home screen with [Projects], the dialog is closed", async ({ page }) => {
  await addProject("Summer");
  await page.goto("/");
  await page.getByRole("button", { name: "New collage" }).click();
  const dialog = page.getByRole("dialog", { name: "New collage" });
  await dialog.getByLabel("Name").fill("Test");
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(page).toHaveURL(/\/projects\/Test$/);

  await page.getByRole("link", { name: "Projects" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("button", { name: "New collage" }).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "New collage" })).toHaveCount(0);
});

test("New collage: switching the unit converts the size; Cancel creates nothing (M7)", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New collage" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New collage" });

  await dialog.getByLabel("Unit").click();
  await page.getByRole("option", { name: "px" }).click();
  await expect(dialog.getByLabel("Width")).toHaveValue("4961");
  await expect(dialog.getByLabel("Height")).toHaveValue("3508");

  await dialog.getByLabel("Unit").click();
  await page.getByRole("option", { name: "cm" }).click();
  await expect(dialog.getByLabel("Width")).toHaveValue("42");

  await dialog.getByLabel("Layout").click();
  await page.getByRole("option", { name: "Slicing" }).click();
  await expect(dialog.getByLabel("Layout")).toContainText("Slicing");

  await dialog.getByLabel("Name").fill("Nope");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  expect(await listProjectFolders()).toEqual([]);
});

test("names longer than 100 characters are refused: New collage, Rename and the preset name row (M73)", async ({ page }) => {
  const tooLong = "a".repeat(101);
  const message = "Name is too long (max 100 characters).";
  await addProject("Summer");
  await page.goto("/");

  await page.getByRole("button", { name: "Actions for Summer" }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  const rename = page.getByRole("dialog", { name: "Rename project" });
  await rename.getByLabel("New name").fill(tooLong);
  await rename.getByRole("button", { name: "Rename" }).click();
  await expect(rename.getByRole("alert")).toHaveText(message);
  await rename.getByRole("button", { name: "Cancel" }).click();
  expect(await listProjectFolders()).toEqual(["Summer"]);

  await page.getByRole("button", { name: "New collage" }).click();
  const dialog = page.getByRole("dialog", { name: "New collage" });
  await dialog.getByLabel("Name").fill(tooLong);
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(dialog.getByRole("alert")).toHaveText(message);
  expect(await listProjectFolders()).toEqual(["Summer"]);

  await dialog.getByRole("button", { name: "Save current size as preset" }).click();
  await dialog.getByLabel("Preset name").fill(tooLong);
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog.getByText(message)).toHaveCount(2);
  const presets = await readFile(projectPath("presets.json"), "utf8").catch(() => "[]");
  expect(presets).not.toContain(tooLong);
});
