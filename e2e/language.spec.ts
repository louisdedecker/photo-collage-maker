import { expect, test, type Page } from "@playwright/test";
import sharp from "sharp";
import { addProject, resetProjects } from "./projects-dir";

// These tests share the test projects folder: run them one after another.
test.describe.configure({ mode: "serial" });

test.beforeEach(async () => {
  await resetProjects();
});

/** Picks a language in the footer's dropdown (M66). */
async function pickLanguage(page: Page, current: string, language: string) {
  await page.getByRole("combobox", { name: current }).filter({ visible: true }).click();
  await page.getByRole("option", { name: language }).click();
}

test("picking Français on the home screen switches to French and is remembered (M53, M66)", async ({ page }) => {
  await addProject("Summer");
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("button", { name: "New collage" })).toBeVisible();

  await pickLanguage(page, "Language", "Français");
  await expect(page.getByRole("button", { name: "Nouveau collage" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Créateur de collages photo" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Langue" })).toContainText("Français");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  expect((await page.context().cookies()).find((c) => c.name === "locale")?.value).toBe("fr");

  await page.reload();
  await expect(page.getByRole("button", { name: "Nouveau collage" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page).toHaveTitle("Créateur de collages photo");

  await page.getByRole("link", { name: "Summer" }).click();
  await expect(page).toHaveURL(/\/projects\/Summer$/);
  const visible = (name: string) => page.getByRole("button", { name, exact: true }).filter({ visible: true });
  await expect(visible("Réorganiser")).toBeVisible();
  await expect(visible("Exporter")).toBeVisible();
  await expect(page.getByTestId("size-summary").filter({ visible: true })).toHaveText(
    "64×48 cm · 300 dpi · 0 photo utilisée",
  );
});

test("in the project screen, a pick keeps the collage and the open Settings section (M66)", async ({ page }) => {
  await addProject("Trip");
  await page.goto("/projects/Trip");
  await page.waitForLoadState("networkidle");
  const files = await Promise.all(
    [1, 2, 3].map(async (i) => ({
      name: `IMG_${i}.jpg`,
      mimeType: "image/jpeg",
      buffer: await sharp({ create: { width: 400, height: 300, channels: 3, background: { r: 40 * i, g: 120, b: 90 } } })
        .jpeg()
        .toBuffer(),
    })),
  );
  await page.getByTestId("big-files-input").setInputFiles(files);
  await page.getByRole("alertdialog").getByRole("button", { name: "Arrange" }).click();
  await expect(page.locator("[data-photo]")).toHaveCount(3);
  await expect(page.locator("footer [role=status]")).toHaveText("Saved");
  const before = await page.locator("[data-photo]").evaluateAll((tiles) =>
    tiles.map((t) => [t.getAttribute("data-photo"), JSON.stringify(t.getBoundingClientRect())]),
  );

  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByRole("spinbutton", { name: "DPI" })).toBeVisible();

  await pickLanguage(page, "Language", "Nederlands");
  await expect(page.getByRole("button", { name: "Instellingen" })).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("spinbutton", { name: "DPI" })).toBeVisible();
  // "Saved" stays: the page is refreshed in place, not reloaded.
  await expect(page.locator("footer [role=status]")).toHaveText("Bewaard");
  await expect(page.getByRole("button", { name: "Herschikken", exact: true })).toBeVisible();
  await expect(page.getByTestId("size-summary")).toHaveText("64×48 cm · 300 dpi · 3 foto’s gebruikt");
  await expect(page.locator("html")).toHaveAttribute("lang", "nl");
  const after = await page.locator("[data-photo]").evaluateAll((tiles) =>
    tiles.map((t) => [t.getAttribute("data-photo"), JSON.stringify(t.getBoundingClientRect())]),
  );
  expect(after).toEqual(before);
});

test.describe("a browser in Dutch", () => {
  test.use({ locale: "nl-BE" });

  test("opens in Dutch at the first visit, without a cookie (M66)", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Nog geen projecten")).toBeVisible();
    await expect(page.getByRole("button", { name: "Nieuwe collage" })).toHaveCount(2);
    await expect(page.locator("html")).toHaveAttribute("lang", "nl");
    await expect(page.getByRole("combobox", { name: "Taal" })).toContainText("Nederlands");
  });
});

test.describe("a browser in German", () => {
  test.use({ locale: "de-DE" });

  test("opens in English (M66)", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("No projects yet")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });
});

test.describe("a browser in French", () => {
  test.use({ locale: "fr-FR" });

  test("opens in French (M66)", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Aucun projet pour l’instant")).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  });
});
