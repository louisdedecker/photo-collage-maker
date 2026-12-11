import { describe, expect, it } from "vitest";
import { addPreset, checkPresetName, DEFAULT_PRESETS, matchingPreset, removePreset, restoreDefaultPresets } from "./presets";
import type { Preset } from "./schemas";

const landscape: Preset = { name: "Puzzle landscape", width: 64, height: 48, unit: "cm", dpi: 300 };
const portrait: Preset = { name: "Puzzle portrait", width: 48, height: 64, unit: "cm", dpi: 300 };
const presets = [landscape, portrait];

describe("checkPresetName (M10)", () => {
  it("needs a name", () => {
    expect(checkPresetName("", presets)).toBe("required");
    expect(checkPresetName("   ", presets)).toBe("required");
  });

  it("refuses a name already used, ignoring case and spaces around it", () => {
    expect(checkPresetName(" puzzle PORTRAIT ", presets)).toBe("unique");
  });

  it("accepts a new name", () => {
    expect(checkPresetName("Small", presets)).toBeNull();
  });
});

describe("checkPresetName: length (M73)", () => {
  it("allows 100 characters and refuses 101 with the 'too-long' rule", () => {
    expect(checkPresetName("a".repeat(100), [])).toBeNull();
    expect(checkPresetName("a".repeat(101), [])).toBe("too-long");
  });

  it("doesn't count spaces around the name", () => {
    expect(checkPresetName(`  ${"a".repeat(100)}  `, [])).toBeNull();
  });

  it("refuses a too-long preset in addPreset", () => {
    expect(addPreset([], { name: "a".repeat(101), width: 10, height: 10, unit: "cm", dpi: 300 })).toEqual({ ok: false, rule: "too-long" });
  });
});

describe("addPreset (M10)", () => {
  it("adds the preset at the end, name trimmed, the list itself unchanged", () => {
    const small = { name: "  Small ", width: 1200, height: 800, unit: "px", dpi: 72 } as const;
    expect(addPreset(presets, small)).toEqual({ ok: true, presets: [landscape, portrait, { ...small, name: "Small" }] });
    expect(presets).toHaveLength(2);
  });

  it("says which rule failed", () => {
    expect(addPreset(presets, { ...landscape, name: "" })).toEqual({ ok: false, rule: "required" });
    expect(addPreset(presets, { ...portrait, name: "puzzle landscape" })).toEqual({ ok: false, rule: "unique" });
  });
});

describe("removePreset (M11)", () => {
  it("removes the preset with that name, default ones included", () => {
    expect(removePreset(presets, "Puzzle landscape")).toEqual([portrait]);
  });

  it("leaves the list as is for an unknown name", () => {
    expect(removePreset(presets, "Nope")).toEqual(presets);
  });
});

describe("matchingPreset (M12)", () => {
  it("finds the first preset with the same size, unit and DPI", () => {
    expect(matchingPreset(presets, { width: 48, height: 64, unit: "cm", dpi: 300 })).toBe(portrait);
    expect(matchingPreset([...presets, { ...portrait, name: "Copy" }], { ...portrait })).toBe(portrait);
  });

  it("prefers the named preset (the one just picked or saved) when it has the same values", () => {
    const copy = { ...portrait, name: "Copy" };
    expect(matchingPreset([...presets, copy], { ...portrait }, "Copy")).toBe(copy);
    expect(matchingPreset([...presets, copy], { ...landscape }, "Copy")).toBe(landscape);
    expect(matchingPreset(presets, { ...portrait }, "Gone")).toBe(portrait);
  });

  it("finds none when any value differs", () => {
    expect(matchingPreset(presets, { width: 48, height: 64, unit: "cm", dpi: 150 })).toBeUndefined();
    expect(matchingPreset(presets, { width: 48, height: 64, unit: "px", dpi: 300 })).toBeUndefined();
    expect(matchingPreset(presets, { width: 48, height: 63, unit: "cm", dpi: 300 })).toBeUndefined();
  });
});

describe("restoreDefaultPresets (M9, M11b)", () => {
  const small: Preset = { name: "Small", width: 20, height: 15, unit: "cm", dpi: 300 };

  it("changes nothing when no default is missing", () => {
    const all = [landscape, small, ...DEFAULT_PRESETS.slice(1)];
    expect(restoreDefaultPresets(all)).toEqual(all);
  });

  it("adds back the one missing default at the end", () => {
    const rest = DEFAULT_PRESETS.slice(1);
    expect(restoreDefaultPresets([...rest, small])).toEqual([...rest, small, landscape]);
  });

  it("adds back every default when all are missing", () => {
    expect(restoreDefaultPresets([])).toEqual(DEFAULT_PRESETS);
    expect(restoreDefaultPresets([small])).toEqual([small, ...DEFAULT_PRESETS]);
  });

  it("keeps a user preset with a default's name (case and spaces ignored) and doesn't add that default", () => {
    const mine: Preset = { name: " puzzle LANDSCAPE ", width: 30, height: 20, unit: "cm", dpi: 150 };
    expect(restoreDefaultPresets([mine])).toEqual([mine, ...DEFAULT_PRESETS.slice(1)]);
  });

  it("never duplicates: restoring twice gives the same list", () => {
    const once = restoreDefaultPresets([small]);
    expect(restoreDefaultPresets(once)).toEqual(once);
  });

  it("leaves the list itself unchanged", () => {
    const list = [small];
    restoreDefaultPresets(list);
    expect(list).toEqual([small]);
  });
});
