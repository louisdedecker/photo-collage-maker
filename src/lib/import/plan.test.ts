import { describe, expect, it } from "vitest";
import { planImport, type DropEntry } from "./plan";

const MB = 1_000_000;
const entry = (name: string, mb: number): DropEntry => ({ name, size: mb * MB });

describe("planImport: project storage limit (M76)", () => {
  const project = (usedMb: number, photos: Record<string, number> = {}) => ({
    maxMb: 1500,
    bytes: usedMb * MB,
    photos: Object.fromEntries(Object.entries(photos).map(([name, mb]) => [name, mb * MB])),
  });

  it("refuses the whole drop when its new bytes would go over the limit", () => {
    const plan = planImport([entry("a.jpg", 200), entry("b.jpg", 100), entry("notes.txt", 1)], [], {
      maxPhotos: 100,
      projectStorage: project(1380),
    });
    expect(plan).toEqual({
      ok: false,
      reason: "project-full",
      limitMb: 1500,
      leftBytes: 120 * MB,
      dropBytes: 300 * MB,
      skipped: 1,
      tooBig: 0,
      tooManyPixels: 0,
    });
  });

  it("accepts a drop that fills the project exactly", () => {
    const plan = planImport([entry("a.jpg", 120)], [], { maxPhotos: 100, projectStorage: project(1380) });
    expect(plan.ok).toBe(true);
  });

  it("counts only the files it will write: skipped, too big and duplicates are left out (§6 Disk and project checks)", () => {
    const plan = planImport(
      [entry("a.jpg", 100), entry("old.jpg", 500), entry("big.jpg", 900), entry("notes.txt", 900)],
      ["old.jpg"],
      { maxPhotos: 100, maxPhotoMb: 800, projectStorage: project(1380, { "old.jpg": 10 }) },
    );
    expect(plan.ok).toBe(true);
  });

  it("counts an overwrite by the size difference", () => {
    const options = (mb: number) => ({ maxPhotos: 100, overwrite: ["old.jpg"], projectStorage: project(1490, { "old.jpg": mb }) });
    expect(planImport([entry("old.jpg", 15)], ["old.jpg"], options(5)).ok).toBe(true);
    expect(planImport([entry("OLD.JPG", 16)], ["old.jpg"], options(5))).toMatchObject({ ok: false, reason: "project-full", dropBytes: 11 * MB });
  });

  it("a renamed copy (-2) is a new file: it counts in full", () => {
    const plan = planImport([entry("a.jpg", 10), entry("x/a.jpg", 10)], [], { maxPhotos: 100, projectStorage: project(1485) });
    expect(plan).toMatchObject({ ok: false, reason: "project-full", dropBytes: 20 * MB });
  });

  it("a project already over its limit refuses any new bytes, and says none are left", () => {
    expect(planImport([entry("a.jpg", 1)], [], { maxPhotos: 100, projectStorage: project(1600) })).toMatchObject({
      ok: false,
      reason: "project-full",
      leftBytes: 0,
    });
  });

  it("the photo limit is checked first (M24)", () => {
    expect(planImport([entry("a.jpg", 900), entry("b.jpg", 900)], [], { maxPhotos: 1, projectStorage: project(0) })).toMatchObject({
      ok: false,
      reason: "limit",
    });
  });

  it("no check without a project storage limit", () => {
    expect(planImport([entry("a.jpg", 9000)], [], { maxPhotos: 100 }).ok).toBe(true);
  });
});
