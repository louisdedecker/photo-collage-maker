import { describe, expect, it } from "vitest";
import { NO_SELECTION, photosToAdd, select } from "./selection";

const order = ["a", "b", "c", "d", "e"];

describe("select (M65)", () => {
  it("a click selects only that one", () => {
    const one = select(NO_SELECTION, "b", "single", order);
    expect(one).toEqual({ selected: ["b"], anchor: "b" });
    expect(select(one, "d", "single", order)).toEqual({ selected: ["d"], anchor: "d" });
  });

  it("Cmd-click adds one, or takes it out", () => {
    let s = select(NO_SELECTION, "b", "single", order);
    s = select(s, "d", "toggle", order);
    expect(s.selected).toEqual(["b", "d"]);
    s = select(s, "b", "toggle", order);
    expect(s).toEqual({ selected: ["d"], anchor: "b" });
  });

  it("Shift-click selects the range from the last clicked one, either way", () => {
    const start = select(NO_SELECTION, "b", "single", order);
    expect(select(start, "d", "range", order).selected).toEqual(["b", "c", "d"]);
    const back = select(select(NO_SELECTION, "d", "single", order), "a", "range", order);
    expect(back).toEqual({ selected: ["a", "b", "c", "d"], anchor: "d" });
    // A second Shift-click starts from the same anchor.
    expect(select(back, "e", "range", order).selected).toEqual(["d", "e"]);
  });

  it("Shift-click with nothing clicked before selects only that one", () => {
    expect(select(NO_SELECTION, "c", "range", order)).toEqual({ selected: ["c"], anchor: "c" });
  });
});

describe("photosToAdd (M64, M65)", () => {
  const placed = new Set(["b"]);

  it("a dragged photo in the selection: every selected photo not in the collage, in grid order", () => {
    expect(photosToAdd("d", ["d", "a", "b"], placed, order)).toEqual(["a", "d"]);
  });

  it("a dragged photo outside the selection: only that one", () => {
    expect(photosToAdd("e", ["a", "c"], placed, order)).toEqual(["e"]);
  });

  it("a photo already in the collage isn't added again", () => {
    expect(photosToAdd("b", [], placed, order)).toEqual([]);
  });
});
