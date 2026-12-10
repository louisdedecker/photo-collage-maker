/**
 * The collage right after a drop (M36), before the server's rebuilt layout arrives: the two photos
 * exchange frames, each shown centred and cropped to cover its new frame. The rebuilt layout then
 * moves every frame of the group to its real place.
 */
import type { Tile, TileImage } from "./collage";

/** Width ÷ height of the tile's whole photo, read back from its image box. */
const photoRatio = ({ w, h, image }: Tile, canvasRatio: number) => (image.width * w * canvasRatio) / (image.height * h);

/** The photo's box covering a frame, centred: the shorter side fits, the longer one is cropped evenly. */
function coverBox(photo: number, frame: number): TileImage {
  if (photo > frame) {
    const width = photo / frame;
    return { left: (1 - width) / 2, top: 0, width, height: 1 };
  }
  const height = frame / photo;
  return { left: 0, top: (1 - height) / 2, width: 1, height };
}

/** `a` and `b` exchange frames; the others stay. The same list when either is missing or they are the same photo. */
export function swapTiles(tiles: readonly Tile[], a: string, b: string, canvasRatio: number): readonly Tile[] {
  const ta = tiles.find((t) => t.id === a);
  const tb = tiles.find((t) => t.id === b);
  if (!ta || !tb || a === b) return tiles;
  const into = (photo: Tile, place: Tile): Tile => ({
    id: photo.id,
    x: place.x,
    y: place.y,
    w: place.w,
    h: place.h,
    image: coverBox(photoRatio(photo, canvasRatio), (place.w * canvasRatio) / place.h),
  });
  return tiles.map((t) => (t.id === a ? into(ta, tb) : t.id === b ? into(tb, ta) : t));
}
