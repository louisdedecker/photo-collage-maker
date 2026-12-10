/**
 * Local rebuild after a swap, add or remove (M36–M38, M28, M39, M55;
 * docs/layout-algorithm.md §6): run on each system in the registry.
 */
import { describe, expect, it } from "vitest";
import type { PinwheelData } from "./pinwheel";
import { addPhotos, removePhoto, replacePhoto, swapPhotos } from "./rebuild";
import { getLayoutSystem, LAYOUT_SYSTEM_IDS } from "./registry";
import type { SlicingData } from "./slicing";
import { leafIds, pathOf, type Tree } from "./slicing/tree";
import { mixedPhotos, overlapArea } from "./test-helpers";
import type { Frame, Frames, Layout, LayoutSystemId, Photo } from "./types";

const CANVAS = 4 / 3;

/**
 * A photo's place in the layout: its leaf, as its place in the tree's leaf order
 * (pinwheel: its block, then its place in the block's leaf order).
 */
function placeOf(layout: Layout, photo: string): string {
  if (layout.system === "slicing") return String(leafIds((layout.data as SlicingData).tree).indexOf(photo));
  const { blocks } = layout.data as PinwheelData;
  const b = blocks.findIndex((block) => pathOf(block, photo) !== null);
  return `${b}:${leafIds(blocks[b]).indexOf(photo)}`;
}

const blockOf = (layout: Layout, photo: string) => placeOf(layout, photo).split(":")[0];

const overlap = (p: Frame, q: Frame) =>
  Math.max(0, Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x)) *
  Math.max(0, Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y));

function expectFilled(frames: Frames, photos: readonly Photo[]) {
  expect(Object.keys(frames).sort()).toEqual(photos.map((p) => p.id).sort());
  expect(Object.values(frames).reduce((sum, f) => sum + f.w * f.h, 0)).toBeCloseTo(1, 9);
  expect(overlapArea(frames)).toBeCloseTo(0, 9);
}

/** Photos whose frame moved or changed size. */
const changed = (before: Frames, after: Frames) =>
  Object.keys(after).filter((id) => {
    const p = before[id];
    const q = after[id];
    return !p || p.x !== q.x || p.y !== q.y || p.w !== q.w || p.h !== q.h;
  });

/** The layout of the system's own kind (a pinwheel, not its slicing fallback). */
function arranged(id: LayoutSystemId, photos: Photo[], seed = 1): Layout {
  for (let s = seed; s < seed + 20; s++) {
    const { layout } = getLayoutSystem(id).arrange(photos, CANVAS, s);
    if (layout.system === id) return layout;
  }
  throw new Error(`no ${id} layout`);
}

describe.each(LAYOUT_SYSTEM_IDS)("local rebuild, %s", (id) => {
  const system = getLayoutSystem(id);
  const photos = mixedPhotos(40);
  const layout = arranged(id, photos);
  const ctx = { photos, canvasRatio: CANVAS, seed: 7 };

  describe("swap", () => {
    // IMG_0 is 3:2, IMG_1 is 2:3: very different shapes.
    const [a, b] = ["IMG_0.jpg", "IMG_1.jpg"];
    const result = swapPhotos(layout, a, b, ctx);

    it("is rebuilt by the system that made the layout", () => {
      expect(result.layout.system).toBe(id);
    });

    it("each swapped photo sits in the other's old leaf", () => {
      expect(placeOf(result.layout, a)).toBe(placeOf(layout, b));
      expect(placeOf(result.layout, b)).toBe(placeOf(layout, a));
    });

    it("each swapped photo's new frame overlaps the other's old frame, without widening to the whole canvas", () => {
      expect(overlap(result.layout.frames[a], layout.frames[b])).toBeGreaterThan(0);
      expect(overlap(result.layout.frames[b], layout.frames[a])).toBeGreaterThan(0);
      expect(result.rebuilt.length).toBeLessThan(photos.length / 2);
    });

    it("frames outside the rebuilt groups are unchanged, crops included", () => {
      const rebuilt = new Set(result.rebuilt);
      expect(rebuilt.has(a) && rebuilt.has(b)).toBe(true);
      for (const p of photos) if (!rebuilt.has(p.id)) expect(result.layout.frames[p.id]).toEqual(layout.frames[p.id]);
      expect(changed(layout.frames, result.layout.frames).every((p) => rebuilt.has(p))).toBe(true);
    });

    it("the frames still fill the canvas, with little cropping", () => {
      expectFilled(result.layout.frames, photos);
      expect(Math.max(...Object.values(result.crops))).toBeLessThan(0.1);
    });

    it("the same seed gives the same result", () => {
      expect(swapPhotos(layout, a, b, ctx)).toEqual(result);
    });

    it("swapping a photo with itself changes nothing", () => {
      const same = swapPhotos(layout, a, a, ctx);
      expect(same.layout).toEqual(layout);
      expect(same.rebuilt).toEqual([]);
    });

    it("forced widening up to the whole canvas: the swapped photos stay in their new leaves (pinwheel: blocks)", () => {
      for (const [p, q] of [[a, b], ["IMG_5.jpg", "IMG_30.jpg"]] as const) {
        const forced = system.rebuild(layout, { kind: "swap", a: p, b: q }, photos, CANVAS, 3, { overCrop: -1 });
        expect(forced.rebuilt.length).toBe(photos.length);
        expectFilled(forced.layout.frames, photos);
        if (forced.layout.system === "pinwheel") {
          expect(blockOf(forced.layout, p)).toBe(blockOf(layout, q));
          expect(blockOf(forced.layout, q)).toBe(blockOf(layout, p));
        } else {
          expect(placeOf(forced.layout, p)).toBe(placeOf(layout, q));
          expect(placeOf(forced.layout, q)).toBe(placeOf(layout, p));
        }
      }
    });

    it("widens when the group can't fit: a 6:1 panorama swapped into a portrait's place", () => {
      const withPano = [...mixedPhotos(20), { id: "pano", width: 6000, height: 1000 }];
      const base = arranged(id, withPano, 2);
      const portrait = "IMG_1.jpg";
      // The smallest branch around the portrait, before the swap.
      const tree: Tree =
        base.system === "slicing"
          ? (base.data as SlicingData).tree
          : (base.data as PinwheelData).blocks[Number(blockOf(base, portrait))];
      const path = pathOf(tree, portrait)!;
      let group: Tree = tree;
      for (const i of path.slice(0, -1)) group = (group as { children: Tree[] }).children[i];
      const result = swapPhotos(base, "pano", portrait, { photos: withPano, canvasRatio: CANVAS, seed: 1 });
      expect(result.rebuilt.length).toBeGreaterThan(leafIds(group).length + 1);
      expect(placeOf(result.layout, "pano")).toBe(placeOf(base, portrait));
      expectFilled(result.layout.frames, withPano);
    });
  });

  describe("remove", () => {
    const after = photos.filter((p) => p.id !== "IMG_12.jpg");
    const result = removePhoto(layout, "IMG_12.jpg", { ...ctx, photos: after });

    it("keeps the canvas filled, without the removed photo", () => {
      expectFilled(result.layout.frames, after);
    });

    it("only rebuilds the area around the removed photo", () => {
      expect(result.rebuilt.length).toBeLessThan(after.length / 2);
      for (const p of after) if (!result.rebuilt.includes(p.id)) expect(result.layout.frames[p.id]).toEqual(layout.frames[p.id]);
    });

    it("keeps cropping low", () => {
      expect(Math.max(...Object.values(result.crops))).toBeLessThan(0.1);
    });

    it("removing photos one after another down to one always leaves a filled canvas", () => {
      let current = layout;
      let left = [...photos];
      for (const p of photos.slice(0, 39)) {
        left = left.filter((q) => q.id !== p.id);
        current = removePhoto(current, p.id, { photos: left, canvasRatio: CANVAS, seed: 1 }).layout;
        expectFilled(current.frames, left);
      }
      expect(current.frames["IMG_39.jpg"]).toMatchObject({ x: 0, y: 0, w: 1, h: 1 });
    });

    it("removing the last photo is refused", () => {
      const solo = [{ id: "solo", width: 4000, height: 3000 }];
      const one = system.arrange(solo, CANVAS, 1).layout;
      expect(() => removePhoto(one, "solo", { photos: [], canvasRatio: CANVAS, seed: 1 })).toThrow();
    });
  });

  describe("add", () => {
    const added = [{ id: "new_1.jpg", width: 3000, height: 2000 }];
    const all = [...photos, ...added];
    const result = addPhotos(layout, added, { ...ctx, photos: all });

    it("keeps the canvas filled, with the new photo", () => {
      expectFilled(result.layout.frames, all);
      expect(result.rebuilt).toContain("new_1.jpg");
    });

    it("the rest of the collage stays put", () => {
      expect(result.rebuilt.length).toBeLessThan(all.length / 2);
      for (const p of photos) if (!result.rebuilt.includes(p.id)) expect(result.layout.frames[p.id]).toEqual(layout.frames[p.id]);
    });

    it("keeps cropping low", () => {
      expect(Math.max(...Object.values(result.crops))).toBeLessThan(0.1);
    });

    it("adds several photos at once", () => {
      const more = mixedPhotos(10).map((p) => ({ ...p, id: `more_${p.id}` }));
      const many = addPhotos(layout, more, { ...ctx, photos: [...photos, ...more] });
      expectFilled(many.layout.frames, [...photos, ...more]);
      expect(many.layout.system).toBe(id);
    });
  });

  describe("replace (an overwritten photo, M23c)", () => {
    // IMG_2 is 4:3; its crop was moved by hand before the overwrite.
    const target = "IMG_2.jpg";
    const before = photos.find((p) => p.id === target)!;
    const moved: Layout = { ...layout, frames: { ...layout.frames, [target]: { ...layout.frames[target], cropX: 0.1, cropY: 0.9 } } };

    describe("same proportions", () => {
      const bigger = photos.map((p) => (p.id === target ? { ...p, width: 8000, height: 6000 } : p));
      const result = replacePhoto(moved, before, { ...ctx, photos: bigger });

      it("no frame changes, the crop goes back to centred", () => {
        expect(result.rebuilt).toEqual([]);
        expect(result.layout.frames[target]).toEqual({ ...layout.frames[target], cropX: 0.5, cropY: 0.5 });
        for (const p of photos) if (p.id !== target) expect(result.layout.frames[p.id]).toEqual(layout.frames[p.id]);
        expect(result.layout.data).toEqual(layout.data);
      });
    });

    describe("new proportions: landscape → portrait", () => {
      const portrait = photos.map((p) => (p.id === target ? { ...p, width: 3000, height: 4000 } : p));
      const result = replacePhoto(moved, before, { ...ctx, photos: portrait });
      const f = result.layout.frames[target];

      it("is rebuilt by the system that made the layout", () => {
        expect(result.layout.system).toBe(id);
      });

      it("the photo keeps its place, its frame overlaps the old one and is now portrait-shaped", () => {
        expect(placeOf(result.layout, target)).toBe(placeOf(layout, target));
        expect(overlap(f, layout.frames[target])).toBeGreaterThan(0);
        expect((f.w * CANVAS) / f.h).toBeLessThan(1);
      });

      it("only its group is rebuilt; the other frames are unchanged", () => {
        expect(result.rebuilt).toContain(target);
        expect(result.rebuilt.length).toBeLessThan(photos.length / 2);
        for (const p of photos) if (!result.rebuilt.includes(p.id)) expect(result.layout.frames[p.id]).toEqual(layout.frames[p.id]);
      });

      it("its crop is centred, the canvas filled, cropping low", () => {
        expect(f).toMatchObject({ cropX: 0.5, cropY: 0.5 });
        expectFilled(result.layout.frames, portrait);
        expect(Math.max(...Object.values(result.crops))).toBeLessThan(0.1);
      });

      it("forced widening up to the whole canvas: it stays in its leaf (pinwheel: its block)", () => {
        const forced = system.rebuild(moved, { kind: "replace", previous: before }, portrait, CANVAS, 3, { overCrop: -1 });
        expectFilled(forced.layout.frames, portrait);
        expect(forced.layout.frames[target]).toMatchObject({ cropX: 0.5, cropY: 0.5 });
        if (forced.layout.system === "pinwheel") expect(blockOf(forced.layout, target)).toBe(blockOf(layout, target));
        else expect(placeOf(forced.layout, target)).toBe(placeOf(layout, target));
      });
    });
  });

  it("a swap on 100 photos takes well under a second", () => {
    const hundred = mixedPhotos(100);
    const big = arranged(id, hundred);
    const start = performance.now();
    swapPhotos(big, "IMG_3.jpg", "IMG_70.jpg", { photos: hundred, canvasRatio: CANVAS, seed: 1 });
    expect(performance.now() - start).toBeLessThan(500);
  });
});

describe("pinwheel local rebuild", () => {
  const photos = mixedPhotos(40);
  const layout = arranged("pinwheel", photos);

  it("removing a block's only photo still gives a valid layout (the whole canvas is rebuilt)", () => {
    // Build a pinwheel where a block holds a single photo by removing the others of the smallest block.
    const { blocks } = layout.data as PinwheelData;
    const smallest = blocks.reduce((m, b, i) => (leafIds(b).length < leafIds(blocks[m]).length ? i : m), 0);
    let current = layout;
    let left = [...photos];
    for (const id of leafIds(blocks[smallest])) {
      left = left.filter((p) => p.id !== id);
      current = removePhoto(current, id, { photos: left, canvasRatio: CANVAS, seed: 2 }).layout;
      expectFilled(current.frames, left);
    }
  });

  it("an added photo goes into one of the blocks", () => {
    const added = [{ id: "new.jpg", width: 2000, height: 3000 }];
    const { layout: after } = addPhotos(layout, added, { photos: [...photos, ...added], canvasRatio: CANVAS, seed: 1 });
    const { blocks } = after.data as PinwheelData;
    expect(blocks.flatMap((b) => leafIds(b)).sort()).toEqual([...photos, ...added].map((p) => p.id).sort());
  });

  it("an added photo whose best spot can't fit tries the next ones before rebuilding the whole canvas", () => {
    // A case that rebuilt the whole canvas when only the best spot was tried.
    const shapes = [[400, 300], [300, 400], [400, 400], [600, 300]];
    const all = Array.from({ length: 43 }, (_, i) => ({ id: `IMG_${i + 1}.jpg`, width: shapes[i % 4][0], height: shapes[i % 4][1] }));
    const base = getLayoutSystem("pinwheel").arrange(all.slice(0, 40), CANVAS, 303).layout;
    const result = addPhotos(base, all.slice(40), { photos: all, canvasRatio: CANVAS, seed: 3 });
    expectFilled(result.layout.frames, all);
    expect(result.rebuilt.length).toBeLessThan(all.length / 2);
  });

  it("a layout is rebuilt by the system that made it: a slicing fallback stays slicing", () => {
    const few = mixedPhotos(4);
    const fallback = getLayoutSystem("pinwheel").arrange(few, CANVAS, 1).layout;
    expect(fallback.system).toBe("slicing");
    const result = swapPhotos(fallback, "IMG_0.jpg", "IMG_1.jpg", { photos: few, canvasRatio: CANVAS, seed: 1 });
    expect(result.layout.system).toBe("slicing");
  });
});
