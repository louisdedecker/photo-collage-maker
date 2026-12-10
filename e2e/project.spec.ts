import { expect, test } from "@playwright/test";
import { addProject } from "./projects-dir";

test("the project screen shows its panes and goes back home", async ({ page }) => {
  await addProject("Summer 2026");
  await page.goto("/projects/Summer%202026");
  await expect(page.getByRole("heading", { name: "Summer 2026" })).toBeVisible();
  // Size and DPI summary from the settings (S3), then the photos in the collage (S4).
  await expect(page.getByTestId("size-summary")).toHaveText("64×48 cm · 300 dpi · 0 photos used");
  for (const name of ["Rearrange", "Export", "Zoom out", "Zoom in", "Fit"]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  }
  // Only right after a Rearrange (M45).
  await expect(page.getByRole("button", { name: "Undo rearrange" })).toHaveCount(0);
  await expect(page.getByText("0 / 100")).toBeVisible();
  await expect(page.getByText("Drop photos here")).toBeVisible();
  await expect(page.getByText("Drop photos or a folder here")).toBeVisible();

  const settings = page.getByRole("button", { name: "Settings" });
  const dpi = page.getByLabel("DPI");
  await expect(dpi).toBeHidden();
  await settings.click();
  await expect(dpi).toBeVisible();
  await settings.click();
  await expect(dpi).toBeHidden();

  await page.getByRole("link", { name: "Projects" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("an unknown project shows the not-found page", async ({ page }) => {
  await page.goto("/projects/Nowhere");
  await expect(page.getByText("This page could not be found.")).toBeVisible();
});
