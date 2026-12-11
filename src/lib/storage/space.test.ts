import { describe, expect, it } from "vitest";
import { enoughDiskSpace } from "./space";

const MB = 1_000_000;

describe("enoughDiskSpace (M75)", () => {
  it("is true when free space minus what will be written stays at or over the limit", () => {
    expect(enoughDiskSpace(5000 * MB, 100 * MB, 1000)).toBe(true);
    expect(enoughDiskSpace(1100 * MB, 100 * MB, 1000)).toBe(true);
  });

  it("is false when what will be written takes free space under the limit", () => {
    expect(enoughDiskSpace(1100 * MB, 100 * MB + 1, 1000)).toBe(false);
    expect(enoughDiskSpace(500 * MB, 0, 1000)).toBe(false);
  });

  it("is false when the disk is already under the limit, even for nothing to write", () => {
    expect(enoughDiskSpace(999 * MB, 0, 1000)).toBe(false);
  });
});
