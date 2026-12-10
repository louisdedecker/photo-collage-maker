import { expect, test } from "@playwright/test";
import { addProject, listProjectFolders, resetProjects } from "./projects-dir";

// These tests share the test projects folder: run them one after another.
test.describe.configure({ mode: "serial" });

test.beforeEach(async () => {
  await resetProjects();
});

test("with no projects, the home screen shows 'No projects yet' (M54)", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("No projects yet")).toBeVisible();
  await expect(page.getByRole("button", { name: "New project" })).toHaveCount(2);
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

test("New project opens the settings dialog and Create opens the project screen", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Name").fill("Test");
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(page).toHaveURL(/\/projects\/Test$/);
  await expect(page.getByRole("heading", { name: "Test" })).toBeVisible();
});
