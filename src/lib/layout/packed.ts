/**
 * Frames packed in flat arrays, for the search loop: scoring thousands of
 * candidate layouts is much faster on arrays than on objects keyed by photo id.
 * Only frame positions: crops are centred (cropX / cropY 0.5) when unpacked.
 */
import type { Frames } from "./types";

/** Frame i belongs to photo `ids[i]` and sits at `rects[4i…4i+3]` = x, y, w, h (canvas fractions). */
export type PackedFrames = { ids: string[]; rects: Float64Array };

export const emptyPacked = (capacity: number): PackedFrames => ({ ids: [], rects: new Float64Array(capacity * 4) });

export function addFrame(into: PackedFrames, id: string, x: number, y: number, w: number, h: number): void {
  const i = into.ids.length * 4;
  into.ids.push(id);
  into.rects[i] = x;
  into.rects[i + 1] = y;
  into.rects[i + 2] = w;
  into.rects[i + 3] = h;
}

export function pack(frames: Frames): PackedFrames {
  const ids = Object.keys(frames);
  const packed = emptyPacked(ids.length);
  for (const id of ids) addFrame(packed, id, frames[id].x, frames[id].y, frames[id].w, frames[id].h);
  return packed;
}

export function unpack({ ids, rects }: PackedFrames): Frames {
  const frames: Frames = {};
  ids.forEach((id, i) => {
    frames[id] = { x: rects[4 * i], y: rects[4 * i + 1], w: rects[4 * i + 2], h: rects[4 * i + 3], cropX: 0.5, cropY: 0.5 };
  });
  return frames;
}
