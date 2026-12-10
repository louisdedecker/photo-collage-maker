import { expect, test } from "@playwright/test";

test("the home screen lists placeholder projects with a ⋯ menu", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Photo Collage Maker" })).toBeVisible();
  const list = page.getByRole("list", { name: "Projects" });
  await expect(list.getByRole("listitem")).toHaveCount(3);

  await page.getByRole("button", { name: "Actions for Summer 2026" }).click();
  await expect(page.getByRole("menuitem", { name: "Rename" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Delete" })).toBeVisible();
});

test("the empty state shows 'No projects yet'", async ({ page }) => {
  await page.goto("/?empty");
  await expect(page.getByText("No projects yet")).toBeVisible();
  await expect(page.getByRole("button", { name: "New project" })).toHaveCount(2);
});

test("New project opens the settings dialog and Create opens the project screen", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  const dialog = page.getByRole("dialog", { name: "New project" });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Name").fill("Test");
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(page).toHaveURL(/\/projects\/Test$/);
  await expect(page.getByRole("heading", { name: "Test" })).toBeVisible();
});
