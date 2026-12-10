"use client";

import { useProjectStore } from "./project-store-provider";
import { thumbnailUrl } from "./thumbnail-grid";

/** Where the whole thumbnail sits relative to its frame (fractions of the frame), see `imageBox`. */
export type TileImage = { left: number; top: number; width: number; height: number };

/** One photo of the collage: its frame as fractions of the canvas, and its thumbnail's box in it. */
export type Tile = { id: string; x: number; y: number; w: number; h: number; image: TileImage };

const percent = (value: number) => `${value * 100}%`;

/**
 * The collage drawn from thumbnails (M42): each frame shows exactly the part of the photo the
 * layout picked (frames and source rectangles, Task 3), edge to edge, no gaps. Fills its parent.
 * The frame of the photo hovered in the source pane is highlighted (M27).
 */
export function Collage({ tiles }: { tiles: readonly Tile[] }) {
  const project = useProjectStore((s) => s.project);
  const versions = useProjectStore((s) => s.thumbnailVersions);
  const hovered = useProjectStore((s) => s.hovered);

  return tiles.map(({ id, x, y, w, h, image }) => (
    <div
      key={id}
      data-photo={id}
      data-highlighted={hovered === id || undefined}
      className="absolute overflow-hidden"
      // 1px wider and taller: frame edges fall between pixels, and the anti-aliased seams would let
      // the background show through. The canvas clips the overlap at its own edges.
      style={{ left: percent(x), top: percent(y), width: `calc(${percent(w)} + 1px)`, height: `calc(${percent(h)} + 1px)` }}
    >
      {/* Thumbnails are already ~800 px: no image optimisation needed. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={thumbnailUrl(project, id, versions[id])}
        alt={id}
        decoding="async"
        draggable={false}
        className="absolute max-w-none"
        style={{
          left: percent(image.left),
          top: percent(image.top),
          width: percent(image.width),
          height: percent(image.height),
        }}
      />
      {/* The hovered thumbnail's frame (M27): a light veil and an inset outline over the photo. */}
      {hovered === id && <div aria-hidden className="absolute inset-0 bg-white/25 ring-3 ring-blue-500 ring-inset" />}
    </div>
  ));
}
