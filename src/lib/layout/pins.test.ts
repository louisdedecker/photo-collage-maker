import { describe, expect, it } from "vitest";
import { keepPins } from "./pins";
import { createRandom } from "./random";
import { applyRandomMove, randomTree } from "./slicing/moves";
import { leafKey as locate } from "./slicing/local";
import { leafIds } from "./slicing/tree";

const ids = Array.from({ length: 12 }, (_, i) => `p${i}`);

describe("keepPins", () => {
  it("over many random moves, pinned photos never leave their leaf (same place in the leaf order)", () => {
    const rng = createRandom(3);
    let tree = randomTree(ids, rng);
    const pins = ["p2", "p7"];
    const before = pins.map((p) => locate(tree, p));
    const move = keepPins(applyRandomMove, locate, pins);
    for (let i = 0; i < 2000; i++) tree = move(tree, rng);
    expect(pins.map((p) => locate(tree, p))).toEqual(before);
    expect(leafIds(tree).sort()).toEqual([...ids].sort());
  });

  it("the other photos still move", () => {
    const rng = createRandom(4);
    const start = randomTree(ids, rng);
    let tree = start;
    const move = keepPins(applyRandomMove, locate, ["p0"]);
    for (let i = 0; i < 200; i++) tree = move(tree, rng);
    expect(leafIds(tree)).not.toEqual(leafIds(start));
  });

  it("without pins it is the move itself", () => {
    expect(keepPins(applyRandomMove, locate, [])).toBe(applyRandomMove);
  });
});
