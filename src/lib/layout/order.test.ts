import { describe, expect, it } from "vitest";
import { fileRanks, naturalCompare, sortByFileName } from "./order";

describe("naturalCompare", () => {
  it("compares numbers inside names by value: IMG_2 before IMG_10", () => {
    expect(["IMG_10.jpg", "IMG_2.jpg", "IMG_1.jpg"].sort(naturalCompare)).toEqual(["IMG_1.jpg", "IMG_2.jpg", "IMG_10.jpg"]);
  });

  it("ignores case", () => {
    expect(["IMG_4.jpg", "img_3.jpg", "IMG_2.jpg"].sort(naturalCompare)).toEqual(["IMG_2.jpg", "img_3.jpg", "IMG_4.jpg"]);
  });

  it("still orders names that differ only by case, so the order never depends on the input order", () => {
    expect(naturalCompare("a.jpg", "A.jpg")).not.toBe(0);
    expect(Math.sign(naturalCompare("a.jpg", "A.jpg"))).toBe(-Math.sign(naturalCompare("A.jpg", "a.jpg")));
  });
});

describe("sortByFileName", () => {
  it("sorts photos by id, naturally, without changing the input", () => {
    const photos = [{ id: "b10" }, { id: "b9" }, { id: "a" }];
    expect(sortByFileName(photos).map((p) => p.id)).toEqual(["a", "b9", "b10"]);
    expect(photos.map((p) => p.id)).toEqual(["b10", "b9", "a"]);
  });
});

describe("fileRanks", () => {
  it("gives each id its place in file-name order, from 0 (first) to 1 (last)", () => {
    const ranks = fileRanks(["IMG_10", "IMG_1", "IMG_2"]);
    expect(ranks.get("IMG_1")).toBe(0);
    expect(ranks.get("IMG_2")).toBe(0.5);
    expect(ranks.get("IMG_10")).toBe(1);
  });

  it("a single photo gets rank 0", () => {
    expect(fileRanks(["only"]).get("only")).toBe(0);
  });
});
