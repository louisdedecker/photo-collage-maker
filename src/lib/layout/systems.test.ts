/** What every layout system must do (M32–M35, M39, M55): run on each system in the registry. */
import { describe, expect, it } from "vitest";
import { getLayoutSystem, LAYOUT_SYSTEM_IDS } from "./registry";
import { fourWayCrossings, median, mixedPhotos, overlapArea, readingCorrelation } from "./test-helpers";
import type { Frame, LayoutSystemId } from "./types";

const CANVAS = 4 / 3;

/** 30 mixed photos, seed 5, measured before Task 5c added the order setting (Node). */
const BEFORE_ORDER: Record<LayoutSystemId, { score: number; img7: Frame }> = {
  pinwheel: {
    score: 0.3064443004854904,
    img7: { x: 0.23754509186771106, y: 0, w: 0.10557559638564931, h: 0.21100176550019423, cropX: 0.5, cropY: 0.5 },
  },
  slicing: {
    score: 1.391414040654634,
    img7: { x: 0.7395937243551014, y: 0.5929776061675306, w: 0.12254412971524636, h: 0.24456418023462898, cropX: 0.5, cropY: 0.5 },
  },
};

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

  it("typical results have no 4-way crossing (at most 3 seeds in 20 have one)", () => {
    // Even with the Free order, 1–2 seeds in 20 end with a crossing; By file name adds about one (Task 5c).
    const withCrossing = Array.from({ length: 20 }, (_, i) => i + 1).filter(
      (seed) => fourWayCrossings(system.arrange(mixedPhotos(40), CANVAS, seed).layout.frames, CANVAS) > 0,
    );
    expect(withCrossing.length).toBeLessThanOrEqual(3);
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

  describe("order", () => {
    const SEEDS = [1, 2, 3, 4, 5];
    const photos = mixedPhotos(40); // IMG_0 … IMG_39: file-name order = index order
    const ids = photos.map((p) => p.id);
    const correlation = (order: "filename" | "free") =>
      SEEDS.reduce((sum, seed) => {
        const { layout } = system.arrange(photos, CANVAS, seed, { order });
        return sum + readingCorrelation(layout.frames, ids, CANVAS);
      }, 0) / SEEDS.length;

    it("By file name is the default", () => {
      expect(system.arrange(photos, CANVAS, 3)).toEqual(system.arrange(photos, CANVAS, 3, { order: "filename" }));
    });

    it("By file name: photos run mostly from the top-left to the bottom-right", () => {
      expect(correlation("filename")).toBeGreaterThan(0.5);
    });

    it("By file name: the order photos come in doesn't matter, only their names", () => {
      const shuffled = [...photos].reverse();
      expect(system.arrange(shuffled, CANVAS, 3).layout).toEqual(system.arrange(photos, CANVAS, 3).layout);
    });

    it("By file name: different seeds still give different layouts", () => {
      expect(system.arrange(photos, CANVAS, 1).layout.frames).not.toEqual(system.arrange(photos, CANVAS, 2).layout.frames);
    });

    it("Free: no relation between file names and places", () => {
      expect(Math.abs(correlation("free"))).toBeLessThan(0.25);
    });

    it("Free: the same layouts as before the order setting existed", () => {
      const result = system.arrange(mixedPhotos(30), CANVAS, 5, { order: "free" });
      const before = BEFORE_ORDER[id];
      expect(result.score).toBeCloseTo(before.score, 12);
      expect(result.layout.frames["IMG_7.jpg"]).toEqual(before.img7);
    });
  });

  it("a single photo fills the canvas", () => {
    const { layout } = system.arrange([{ id: "solo", width: 4000, height: 3000 }], CANVAS, 1);
    expect(layout.frames.solo).toMatchObject({ x: 0, y: 0, w: 1, h: 1 });
  });
});
