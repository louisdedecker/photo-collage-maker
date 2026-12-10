/** What every layout system must do (M32–M35, M39, M55): run on each system in the registry. */
import { describe, expect, it } from "vitest";
import { getLayoutSystem, LAYOUT_SYSTEM_IDS } from "./registry";
import { fourWayCrossings, median, mixedPhotos, overlapArea } from "./test-helpers";

const CANVAS = 4 / 3;

describe("registry", () => {
  it("lists Pinwheel first (the default) and Slicing", () => {
    expect(LAYOUT_SYSTEM_IDS).toEqual(["pinwheel", "slicing"]);
  });

  it("gives the system for an id", () => {
    for (const id of LAYOUT_SYSTEM_IDS) expect(getLayoutSystem(id).id).toBe(id);
  });

  it("rebuild is not there yet (Task 6)", () => {
    const system = getLayoutSystem("slicing");
    const { layout } = system.arrange(mixedPhotos(3), CANVAS, 1);
    expect(() => system.rebuild(layout, { kind: "remove", id: "IMG_0.jpg" }, mixedPhotos(3), CANVAS, 1)).toThrow();
  });
});

describe.each(LAYOUT_SYSTEM_IDS)("layout system %s", (id) => {
  const system = getLayoutSystem(id);

  it("the same photos and seed give the same layout", () => {
    const photos = mixedPhotos(30);
    expect(system.arrange(photos, CANVAS, 123)).toEqual(system.arrange(photos, CANVAS, 123));
  });

  it("different seeds give different layouts", () => {
    const photos = mixedPhotos(30);
    expect(system.arrange(photos, CANVAS, 1).layout.frames).not.toEqual(system.arrange(photos, CANVAS, 2).layout.frames);
  });

  it("gives every photo a frame, and the frames fill the canvas without overlapping", () => {
    for (const n of [7, 40]) {
      const photos = mixedPhotos(n);
      const { layout } = system.arrange(photos, CANVAS, 7);
      expect(Object.keys(layout.frames).sort()).toEqual(photos.map((p) => p.id).sort());
      const area = Object.values(layout.frames).reduce((sum, f) => sum + f.w * f.h, 0);
      expect(area).toBeCloseTo(1, 9);
      expect(overlapArea(layout.frames)).toBeCloseTo(0, 9);
      for (const f of Object.values(layout.frames)) {
        expect(f.x).toBeGreaterThanOrEqual(-1e-9);
        expect(f.y).toBeGreaterThanOrEqual(-1e-9);
        expect(f.x + f.w).toBeLessThanOrEqual(1 + 1e-9);
        expect(f.y + f.h).toBeLessThanOrEqual(1 + 1e-9);
      }
    }
  });

  it("40 mixed photos on 4:3: max crop under 10%, median under 3%", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const crops = Object.values(system.arrange(mixedPhotos(40), CANVAS, seed).crops);
      expect(Math.max(...crops)).toBeLessThan(0.1);
      expect(median(crops)).toBeLessThan(0.03);
    }
  });

  it("photos get roughly the same area: each between ⅓ and 3× its fair share", () => {
    for (const n of [20, 40, 100]) {
      for (const seed of [1, 2, 3]) {
        for (const f of Object.values(system.arrange(mixedPhotos(n), CANVAS, seed).layout.frames)) {
          const share = f.w * f.h * n;
          expect(share).toBeGreaterThan(1 / 3);
          expect(share).toBeLessThan(3);
        }
      }
    }
  });

  it("typical results have no 4-way crossing", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const { layout } = system.arrange(mixedPhotos(40), CANVAS, seed);
      expect(fourWayCrossings(layout.frames, CANVAS)).toBe(0);
    }
  });

  it("100 photos arrange in under 1 s", () => {
    const photos = mixedPhotos(100);
    const start = performance.now();
    system.arrange(photos, CANVAS, 99);
    expect(performance.now() - start).toBeLessThan(1000);
  });

  it("well-fitting photos are not flagged", () => {
    const photos = [
      { id: "a", width: 2000, height: 3000 },
      { id: "b", width: 2000, height: 3000 },
    ];
    expect(system.arrange(photos, CANVAS, 1).overCropped).toEqual([]);
  });

  it("a single photo fills the canvas", () => {
    const { layout } = system.arrange([{ id: "solo", width: 4000, height: 3000 }], CANVAS, 1);
    expect(layout.frames.solo).toMatchObject({ x: 0, y: 0, w: 1, h: 1 });
  });
});
