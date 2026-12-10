import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import messages from "../../messages/en.json";

describe("top bar summary (S3, S4)", () => {
  const t = createTranslator({ locale: "en", messages, namespace: "Project" });
  const summary = (photos: number) =>
    t("sizeSummary", { width: "64", height: "48", unit: "cm", dpi: "300", photos });

  it("ends with the photos used, with a plural", () => {
    expect(summary(0)).toBe("64×48 cm · 300 dpi · 0 photos used");
    expect(summary(1)).toBe("64×48 cm · 300 dpi · 1 photo used");
    expect(summary(12)).toBe("64×48 cm · 300 dpi · 12 photos used");
  });
});
