import { describe, expect, it } from "vitest";
import { filterDrop, hasHeic, uploadCap, uploadTooBig, withBrowserSkips } from "./filter";
import type { ImportResult } from "./index";

const MB = 1_000_000;

/** A picked file of `size` bytes, without its bytes: the filter reads only the path and the size. */
const picked = (path: string, size = 1000) => ({ path, file: { size } });

describe("filterDrop (M71)", () => {
  it("keeps the photos, leaves out unsupported files, counted as skipped (M18)", () => {
    const files = [picked("trip/IMG_1.jpg"), picked("notes.txt"), picked("IMG_2.HEIC"), picked("movie.mov"), picked("noext")];
    const out = filterDrop(files, 10);
    expect(out.send.map((f) => f.path)).toEqual(["trip/IMG_1.jpg", "IMG_2.HEIC"]);
    expect(out.skipped).toBe(3);
    expect(out.tooBig).toBe(0);
  });

  it("leaves out hidden files (macOS ._ files, .DS_Store) as skipped", () => {
    const out = filterDrop([picked("trip/._IMG_1.jpg"), picked("trip/.DS_Store"), picked("trip/IMG_1.jpg")], 10);
    expect(out.send.map((f) => f.path)).toEqual(["trip/IMG_1.jpg"]);
    expect(out.skipped).toBe(2);
  });

  it("leaves out photos over the size limit, counted apart (M18b); at the limit is kept", () => {
    const files = [picked("a.jpg", 10 * MB), picked("b.jpg", 10 * MB + 1), picked("c.png", 50 * MB)];
    const out = filterDrop(files, 10);
    expect(out.send.map((f) => f.path)).toEqual(["a.jpg"]);
    expect(out.tooBig).toBe(2);
    expect(out.skipped).toBe(0);
  });

  it("counts a big file that isn't a photo as skipped, not too big (as the server does)", () => {
    const out = filterDrop([picked("video.mp4", 200 * MB)], 10);
    expect(out.send).toEqual([]);
    expect(out.skipped).toBe(1);
    expect(out.tooBig).toBe(0);
  });

  it("keeps every photo when no size limit is given", () => {
    expect(filterDrop([picked("a.jpg", 500 * MB)]).send).toHaveLength(1);
  });
});

describe("hasHeic (M19)", () => {
  it("is true only when a HEIC photo will be sent: any case, not left out as too big", () => {
    expect(hasHeic([picked("a.jpg"), picked("trip/IMG_2.HEIC")])).toBe(true);
    expect(hasHeic([picked("a.heic")])).toBe(true);
    expect(hasHeic([picked("a.jpg"), picked("b.png"), picked("heic.txt")])).toBe(false);
    expect(hasHeic([picked("a.heic", 11 * MB)], 10)).toBe(false);
    expect(hasHeic([])).toBe(false);
  });
});

describe("withBrowserSkips (M71)", () => {
  const imported: ImportResult = { ok: true, imported: ["a.jpg"], duplicates: [], skipped: 1 };

  it("adds the files left out in the browser to the server's counts", () => {
    expect(withBrowserSkips(imported, { skipped: 2, tooBig: 1 }, 10)).toEqual({
      ...imported,
      skipped: 3,
      tooBig: { files: 1, limitMb: 10 },
    });
    const both: ImportResult = { ...imported, tooBig: { files: 2, limitMb: 10 } };
    expect(withBrowserSkips(both, { skipped: 0, tooBig: 1 }, 10)).toMatchObject({ tooBig: { files: 3, limitMb: 10 } });
  });

  it("adds them to a refused drop too (M24)", () => {
    const refused: ImportResult = { ok: false, reason: "limit", limit: 100, fit: 1, photos: 3, skipped: 0 };
    expect(withBrowserSkips(refused, { skipped: 1, tooBig: 2 }, 10)).toEqual({
      ...refused,
      skipped: 1,
      tooBig: { files: 2, limitMb: 10 },
    });
  });

  it("changes nothing when nothing was left out", () => {
    expect(withBrowserSkips(imported, { skipped: 0, tooBig: 0 }, 10)).toEqual(imported);
  });
});

describe("upload cap (M71)", () => {
  it("is MAX_PHOTOS × MAX_PHOTO_MB plus 10 MB", () => {
    expect(uploadCap(100, 10)).toBe(1010 * MB);
  });

  it("refuses a missing or unreadable Content-Length and one over the cap; at the cap is ok", () => {
    const cap = uploadCap(2, 1);
    expect(uploadTooBig(null, cap)).toBe(true);
    expect(uploadTooBig("", cap)).toBe(true);
    expect(uploadTooBig("abc", cap)).toBe(true);
    expect(uploadTooBig("-5", cap)).toBe(true);
    expect(uploadTooBig(String(cap + 1), cap)).toBe(true);
    expect(uploadTooBig(String(cap), cap)).toBe(false);
    expect(uploadTooBig("0", cap)).toBe(false);
  });
});
