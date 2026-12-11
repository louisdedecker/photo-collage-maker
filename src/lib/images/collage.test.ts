import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { renderCollage } from "./collage";

type Rgb = [number, number, number];

/** A JPG `width` × `height`, left half `left`, right half `right`. */
async function halves(width: number, height: number, left: Rgb, right: Rgb, orientation?: number) {
  const half = (c: Rgb) => sharp({ create: { width: width / 2, height, channels: 3, background: { r: c[0], g: c[1], b: c[2] } } }).png().toBuffer();
  const image = sharp({ create: { width, height, channels: 3, background: "black" } })
    .composite([
      { input: await half(left), left: 0, top: 0 },
      { input: await half(right), left: width / 2, top: 0 },
    ])
    .jpeg({ quality: 100 });
  if (orientation) image.withMetadata({ orientation });
  return new Uint8Array(await image.toBuffer());
}

async function pixel(jpg: Uint8Array, x: number, y: number): Promise<Rgb> {
  const { data, info } = await sharp(jpg).raw().toBuffer({ resolveWithObject: true });
  const at = (y * info.width + x) * info.channels;
  return [data[at], data[at + 1], data[at + 2]];
}

function expectColour(actual: Rgb, expected: Rgb) {
  for (let i = 0; i < 3; i++) expect(Math.abs(actual[i] - expected[i]), `${actual} ≈ ${expected}`).toBeLessThan(12);
}

const RED: Rgb = [255, 0, 0];
const GREEN: Rgb = [0, 255, 0];
const BLUE: Rgb = [0, 0, 255];
const WHITE: Rgb = [255, 255, 255];

describe("renderCollage (M47, M48)", () => {
  it("draws each source rectangle into its box, at the canvas's full pixel size, as a JPG with the DPI", async () => {
    const photo = await halves(200, 100, RED, GREEN);
    const jpg = await renderCollage({ width: 200, height: 100, dpi: 300 }, [
      { source: photo, rect: { x: 0, y: 0, w: 100, h: 100 }, box: { left: 0, top: 0, width: 100, height: 100 } },
      { source: photo, rect: { x: 100, y: 0, w: 100, h: 100 }, box: { left: 100, top: 0, width: 100, height: 100 } },
    ]);
    const meta = await sharp(jpg).metadata();
    expect(meta).toMatchObject({ format: "jpeg", width: 200, height: 100, density: 300, space: "srgb" });
    expect(meta.icc).toBeDefined();
    expectColour(await pixel(jpg, 50, 50), RED);
    expectColour(await pixel(jpg, 150, 50), GREEN);
  });

  it("refuses to open a photo over `maxPixels`, a second guard after the import's check (M70)", async () => {
    const photo = await halves(200, 100, RED, GREEN);
    const piece = { source: photo, rect: { x: 0, y: 0, w: 200, h: 100 }, box: { left: 0, top: 0, width: 20, height: 10 } };
    await expect(renderCollage({ width: 20, height: 10, dpi: 72 }, [piece], { maxPixels: 19_999 })).rejects.toThrow(/pixel limit/);
    await expect(renderCollage({ width: 20, height: 10, dpi: 72 }, [piece], { maxPixels: 20_000 })).resolves.toBeInstanceOf(Uint8Array);
  });

  it("scales the source rectangle to the box; fractional rectangles are rounded inside the photo", async () => {
    const photo = await halves(200, 100, BLUE, WHITE);
    const jpg = await renderCollage({ width: 40, height: 80, dpi: 72 }, [
      { source: photo, rect: { x: 100.4, y: -0.2, w: 99.9, h: 100.3 }, box: { left: 0, top: 0, width: 40, height: 40 } },
      { source: photo, rect: { x: 0, y: 0, w: 100, h: 100 }, box: { left: 0, top: 40, width: 40, height: 40 } },
    ]);
    expectColour(await pixel(jpg, 20, 20), WHITE);
    expectColour(await pixel(jpg, 20, 60), BLUE);
  });

  it("applies the EXIF orientation before cutting the source rectangle (rectangles are in the upright photo)", async () => {
    // Stored 200 × 100 red | green, orientation 6 (rotate 90° clockwise): upright it is 100 × 200, red on top.
    const photo = await halves(200, 100, RED, GREEN, 6);
    const jpg = await renderCollage({ width: 100, height: 100, dpi: 72 }, [
      { source: photo, rect: { x: 0, y: 100, w: 100, h: 100 }, box: { left: 0, top: 0, width: 100, height: 100 } },
    ]);
    expectColour(await pixel(jpg, 50, 50), GREEN);
  });
});
