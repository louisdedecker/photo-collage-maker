import { expect, test } from "@playwright/test";

test("the start page shows the app title", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Photo Collage Maker" })).toBeVisible();
});
