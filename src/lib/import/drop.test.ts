import { describe, expect, it } from "vitest";
import { filesFromEntries, filesFromInput, type EntryLike } from "./drop";

const fileEntry = (fullPath: string): EntryLike => ({
  isFile: true,
  isDirectory: false,
  fullPath,
  file: (ok) => ok(new File(["x"], fullPath.split("/").pop()!)),
});

/** A folder whose reader hands out its entries in batches of `batch`, like Chrome (100 at a time). */
const dirEntry = (fullPath: string, children: EntryLike[], batch = 2): EntryLike => ({
  isFile: false,
  isDirectory: true,
  fullPath,
  createReader: () => {
    let at = 0;
    return {
      readEntries: (ok) => {
        const next = children.slice(at, at + batch);
        at += batch;
        setTimeout(() => ok(next), 0);
      },
    };
  },
});

describe("filesFromEntries", () => {
  it("walks dropped folders and their subfolders; each file keeps its path in the drop (M17)", async () => {
    const entries = [
      dirEntry("/trip", [
        fileEntry("/trip/a.jpg"),
        dirEntry("/trip/day 2", [fileEntry("/trip/day 2/b.heic"), fileEntry("/trip/day 2/c.png")]),
        fileEntry("/trip/notes.txt"),
        fileEntry("/trip/d.webp"),
      ]),
      fileEntry("/e.jpg"),
    ];
    const files = await filesFromEntries(entries);
    expect(files.map((f) => f.path)).toEqual(["trip/a.jpg", "trip/day 2/b.heic", "trip/day 2/c.png", "trip/notes.txt", "trip/d.webp", "e.jpg"]);
    expect(files.map((f) => f.file.name)).toEqual(["a.jpg", "b.heic", "c.png", "notes.txt", "d.webp", "e.jpg"]);
  });

  it("returns nothing for an empty folder", async () => {
    expect(await filesFromEntries([dirEntry("/empty", [])])).toEqual([]);
  });
});

describe("filesFromInput", () => {
  it("uses the path inside the picked folder, or the file name for picked files (M16)", () => {
    const inFolder = new File(["x"], "a.jpg");
    Object.defineProperty(inFolder, "webkitRelativePath", { value: "trip/day 1/a.jpg" });
    const single = new File(["x"], "b.jpg");
    expect(filesFromInput([inFolder, single]).map((f) => f.path)).toEqual(["trip/day 1/a.jpg", "b.jpg"]);
  });
});
