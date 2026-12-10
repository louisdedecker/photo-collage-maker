import { describe, expect, it } from "vitest";
import { createRandom } from "../random";
import { applyRandomMove, flip, insertPhoto, movePhoto, randomTree, removePhoto, swapPhotos } from "./moves";
import { leafIds, type Tree } from "./tree";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
const sorted = (tree: Tree) => leafIds(tree).sort();

function isBinary(tree: Tree): boolean {
  return "photo" in tree || (tree.children.length === 2 && tree.children.every(isBinary));
}

describe("randomTree", () => {
  it("holds every photo exactly once, as a binary tree", () => {
    const tree = randomTree(ids(25), createRandom(1));
    expect(sorted(tree)).toEqual(ids(25).sort());
    expect(isBinary(tree)).toBe(true);
  });

  it("is a single leaf for one photo", () => {
    expect(randomTree(["solo"], createRandom(1))).toEqual({ photo: "solo" });
  });

  it("the same seed gives the same tree, another seed another tree", () => {
    const a = randomTree(ids(20), createRandom(5));
    expect(randomTree(ids(20), createRandom(5))).toEqual(a);
    expect(randomTree(ids(20), createRandom(6))).not.toEqual(a);
  });
});

describe("moves", () => {
  const two: Tree = { split: "side-by-side", children: [{ photo: "a" }, { photo: "b" }] };

  it("flip a branch turns side by side into stacked", () => {
    expect(flip(two, 0)).toEqual({ split: "stacked", children: [{ photo: "a" }, { photo: "b" }] });
  });

  it("swap two photos exchanges their places", () => {
    expect(swapPhotos(two, "a", "b")).toEqual({ split: "side-by-side", children: [{ photo: "b" }, { photo: "a" }] });
  });

  it("move a photo elsewhere takes it out and glues it next to another node", () => {
    // after taking c out: side-by-side(a, b); preorder nodes: 0 = root, 1 = a, 2 = b
    const three: Tree = {
      split: "side-by-side",
      children: [{ photo: "a" }, { split: "side-by-side", children: [{ photo: "b" }, { photo: "c" }] }],
    };
    const moved = movePhoto(three, "c", 1, "stacked", "after");
    expect(moved).toEqual({
      split: "side-by-side",
      children: [{ split: "stacked", children: [{ photo: "a" }, { photo: "c" }] }, { photo: "b" }],
    });
  });

  it("remove a photo: its sibling takes its parent's place", () => {
    const three: Tree = {
      split: "side-by-side",
      children: [{ photo: "a" }, { split: "stacked", children: [{ photo: "b" }, { photo: "c" }] }],
    };
    expect(removePhoto(three, "b")).toEqual({ split: "side-by-side", children: [{ photo: "a" }, { photo: "c" }] });
    expect(removePhoto({ photo: "a" }, "a")).toBeNull();
  });

  it("insert a photo glues it next to the n-th node (preorder)", () => {
    // preorder nodes of two: 0 = root, 1 = a, 2 = b
    expect(insertPhoto(two, "c", 2, "stacked", "before")).toEqual({
      split: "side-by-side",
      children: [{ photo: "a" }, { split: "stacked", children: [{ photo: "c" }, { photo: "b" }] }],
    });
    expect(insertPhoto({ photo: "a" }, "b", 0, "side-by-side", "after")).toEqual(two);
  });

  it("moves never touch the tree they're given", () => {
    const copy = structuredClone(two);
    flip(two, 0);
    swapPhotos(two, "a", "b");
    expect(two).toEqual(copy);
  });

  it("random moves always keep every photo exactly once in a binary tree", () => {
    const rng = createRandom(9);
    let tree = randomTree(ids(30), rng);
    for (let i = 0; i < 2000; i++) {
      tree = applyRandomMove(tree, rng);
      expect(isBinary(tree)).toBe(true);
    }
    expect(sorted(tree)).toEqual(ids(30).sort());
  });
});
