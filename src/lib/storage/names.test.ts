import { describe, expect, it } from "vitest";
import { checkProjectName, isPlainFileName, MAX_NAME_LENGTH } from "./names";

describe("project name rules (M3)", () => {
  it("accepts a plain name that no project uses", () => {
    expect(checkProjectName("Holiday 2026", ["Other"])).toBeNull();
  });

  it("requires a name: empty or only spaces fails the 'required' rule", () => {
    expect(checkProjectName("", [])).toBe("required");
    expect(checkProjectName("   ", [])).toBe("required");
  });

  it.each(["/", "\\", ":", "*", "?", '"', "<", ">", "|"])("refuses the forbidden character %s", (char) => {
    expect(checkProjectName(`a${char}b`, [])).toBe("forbidden");
  });

  it("refuses a name starting with '.': '.', '..' and hidden folders", () => {
    expect(checkProjectName(".", [])).toBe("forbidden");
    expect(checkProjectName("..", [])).toBe("forbidden");
    expect(checkProjectName(".hidden", [])).toBe("forbidden");
  });

  it("requires a unique name, case ignored (folders on macOS ignore case)", () => {
    expect(checkProjectName("Holiday", ["Holiday"])).toBe("unique");
    expect(checkProjectName("holiday", ["Holiday"])).toBe("unique");
    expect(checkProjectName(" Holiday ", ["Holiday"])).toBe("unique");
  });

  it("refuses 'presets.json', the shared presets file next to the projects", () => {
    expect(checkProjectName("presets.json", [])).toBe("unique");
  });

  it("lets a rename keep its own name, or change only its case", () => {
    expect(checkProjectName("Holiday", ["Holiday", "Other"], "Holiday")).toBeNull();
    expect(checkProjectName("HOLIDAY", ["Holiday", "Other"], "Holiday")).toBeNull();
    expect(checkProjectName("Other", ["Holiday", "Other"], "Holiday")).toBe("unique");
  });

  it("allows 100 characters and refuses 101 with the 'too-long' rule (M73)", () => {
    expect(MAX_NAME_LENGTH).toBe(100);
    expect(checkProjectName("a".repeat(100), [])).toBeNull();
    expect(checkProjectName("a".repeat(101), [])).toBe("too-long");
  });

  it("doesn't count spaces around the name toward its length (M73)", () => {
    expect(checkProjectName(`  ${"a".repeat(100)}  `, [])).toBeNull();
  });
});

describe("plain file names (M74)", () => {
  it.each(["IMG_1.jpg", "exported_2026-12-10_14-32_2.jpg", "Photo 1 (copy).JPG", "été.jpg"])("accepts %s", (name) => {
    expect(isPlainFileName(name)).toBe(true);
  });

  it.each(["", ".", "..", ".hidden", "../settings.json", "..%2Fsettings.json", "a/b.jpg", "a\\b.jpg", "/etc/passwd", "a..b.jpg", "IMG\0.jpg"])(
    "refuses %j",
    (name) => {
      expect(isPlainFileName(name)).toBe(false);
    },
  );
});
