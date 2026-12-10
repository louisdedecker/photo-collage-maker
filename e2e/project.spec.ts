import { expect, test } from "@playwright/test";

test("the project screen shows its panes and goes back home", async ({ page }) => {
  await page.goto("/projects/Summer%202026");
  await expect(page.getByRole("heading", { name: "Summer 2026" })).toBeVisible();
  for (const name of ["Undo rearrange", "Rearrange", "Export", "Zoom out", "Zoom in", "Fit"]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await expect(page.getByText("0 / 100")).toBeVisible();
  await expect(page.getByText("Drop photos here")).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Saved");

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
