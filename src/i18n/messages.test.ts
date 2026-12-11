import { describe, expect, it } from "vitest";
import { createTranslator } from "next-intl";
import en from "../../messages/en.json";
import fr from "../../messages/fr.json";
import nl from "../../messages/nl.json";

describe("top bar summary (S3, S4)", () => {
  const t = createTranslator({ locale: "en", messages: en, namespace: "Project" });
  const summary = (photos: number) =>
    t("sizeSummary", { width: "64", height: "48", unit: "cm", dpi: "300", photos });

  it("ends with the photos used, with a plural", () => {
    expect(summary(0)).toBe("64×48 cm · 300 dpi · 0 photos used");
    expect(summary(1)).toBe("64×48 cm · 300 dpi · 1 photo used");
    expect(summary(12)).toBe("64×48 cm · 300 dpi · 12 photos used");
  });
});

type Messages = { [key: string]: string | Messages };

/** Every message, flattened to "Namespace.key" → text. */
function flatten(messages: Messages, prefix = ""): Record<string, string> {
  return Object.fromEntries(
    Object.entries(messages).flatMap(([key, value]) =>
      typeof value === "string" ? [[prefix + key, value]] : Object.entries(flatten(value, `${prefix}${key}.`)),
    ),
  );
}

/** The argument names of a message: {count}, {name, plural, …}; not the words inside plural branches. */
const placeholders = (text: string) =>
  [...new Set([...text.matchAll(/\{\s*([A-Za-z_]\w*)\s*[,}]/g)].map((m) => m[1]))].sort();

describe("translations (M53)", () => {
  const english = flatten(en);

  it.each([
    ["fr", fr],
    ["nl", nl],
  ])("%s has the same keys as en", (_, messages) => {
    expect(Object.keys(flatten(messages)).sort()).toEqual(Object.keys(english).sort());
  });

  it.each([
    ["fr", fr],
    ["nl", nl],
  ])("%s uses the same placeholders as en", (_, messages) => {
    const flat = flatten(messages);
    for (const [key, text] of Object.entries(english)) {
      expect([key, placeholders(flat[key] ?? "")]).toEqual([key, placeholders(text)]);
    }
  });

  it.each([
    ["fr", fr],
    ["nl", nl],
  ])("every %s message formats", (locale, messages) => {
    const t = createTranslator({ locale, messages, onError: (error) => { throw error; } });
    const values = { count: 2, max: 500, name: "IMG_1.jpg", width: "64", height: "48", unit: "cm", dpi: 300, photos: 2,
      file: "a.jpg", percent: 100, done: 1, total: 2, limit: 10, fit: 1, chars: "/", crop: 0.2, photo: "a", target: "b",
      system: "Pinwheel", version: "0.1.0", value: 3, number: 1, type: "Portrait", min: 72, megapixels: "97.7", left: 120, drop: 300, hours: 4,
      form: "hoursMinutes", minutes: 20, contact: () => "a@b.c", date: "11 December 2026", days: 30,
      b: (chunks: unknown) => String(chunks), dpa: (chunks: unknown) => String(chunks) };
    for (const key of Object.keys(flatten(messages))) {
      expect(() => t(key as never, values as never)).not.toThrow();
    }
  });
});

describe("numbers follow the language", () => {
  it("writes decimals with a comma in French and Dutch", () => {
    const summary = (locale: string, messages: Messages) =>
      createTranslator({ locale, messages, namespace: "Project" as never })("sizeSummary" as never, {
        width: new Intl.NumberFormat(locale).format(64.5),
        height: "48",
        unit: "cm",
        dpi: "300",
        photos: 1,
      } as never);
    expect(summary("fr", fr)).toContain("64,5");
    expect(summary("nl", nl)).toContain("64,5");
    expect(summary("en", en)).toContain("64.5");
  });
});
