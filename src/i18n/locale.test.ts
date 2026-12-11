import { describe, expect, it } from "vitest";
import { pickLocale } from "./locale";

describe("pickLocale (M66)", () => {
  it("uses the locale cookie when it holds en, fr or nl", () => {
    expect(pickLocale("fr", "nl-BE")).toBe("fr");
    expect(pickLocale("nl", undefined)).toBe("nl");
    expect(pickLocale("en", "fr-FR,fr;q=0.9")).toBe("en");
  });

  it("ignores a cookie with another value", () => {
    expect(pickLocale("de", "fr")).toBe("fr");
    expect(pickLocale("", "nl")).toBe("nl");
    expect(pickLocale("FR ", undefined)).toBe("en");
  });

  it("without a cookie, follows the browser's language: French or Dutch, any region", () => {
    expect(pickLocale(undefined, "fr-BE")).toBe("fr");
    expect(pickLocale(undefined, "nl-BE,nl;q=0.9")).toBe("nl");
    expect(pickLocale(undefined, "FR-ca")).toBe("fr");
  });

  it("takes the first supported language by weight, then by order", () => {
    expect(pickLocale(undefined, "de-DE,de;q=0.9,nl;q=0.8,fr;q=0.7")).toBe("nl");
    expect(pickLocale(undefined, "de, fr;q=0.5, nl;q=0.8")).toBe("nl");
    expect(pickLocale(undefined, "en-US,en;q=0.9,fr;q=0.8")).toBe("en");
    expect(pickLocale(undefined, "fr;q=0.4, en;q=0.6")).toBe("en");
  });

  it("skips languages with q=0", () => {
    expect(pickLocale(undefined, "fr;q=0, nl;q=0.1")).toBe("nl");
  });

  it("falls back to English", () => {
    expect(pickLocale(undefined, undefined)).toBe("en");
    expect(pickLocale(undefined, "")).toBe("en");
    expect(pickLocale(undefined, "de-DE,de;q=0.9")).toBe("en");
    expect(pickLocale(undefined, "*")).toBe("en");
    expect(pickLocale(undefined, "garbage;;;q=x")).toBe("en");
  });
});
