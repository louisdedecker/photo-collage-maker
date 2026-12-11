import { beforeEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
const set = vi.fn();
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set }) }));

const { chooseLocale } = await import("./locale");

describe("chooseLocale (M66)", () => {
  beforeEach(() => {
    refresh.mockClear();
    set.mockClear();
  });

  it("saves the locale cookie for about a year and refreshes the page", async () => {
    await chooseLocale("fr");
    expect(set).toHaveBeenCalledWith("locale", "fr", expect.objectContaining({ path: "/", maxAge: 60 * 60 * 24 * 365 }));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("refuses an unknown language", async () => {
    await expect(chooseLocale("de")).rejects.toThrow(TypeError);
    await expect(chooseLocale(42 as never)).rejects.toThrow(TypeError);
    expect(set).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });
});
