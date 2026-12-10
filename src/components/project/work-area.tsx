import { CanvasView, ZoomControls } from "./canvas-view";
import type { Tile } from "./collage";
import { DropZone } from "./drop-zone";

type WorkAreaProps = {
  /** No photos yet: the big drop zone instead of the canvas (M15, M16). */
  empty: boolean;
  /** Canvas width ÷ height, from the project size. */
  ratio: number;
  /** The collage, or null while the project has no layout (empty canvas, M30). */
  tiles: readonly Tile[] | null;
};

/**
 * Work area (spec §4, M42, M43): the collage at the project ratio, centred on white with a soft
 * shadow, fit to the area and zoomable; an empty canvas when there is no layout yet (M30); the big
 * drop zone while the project has no photos.
 */
export function WorkArea({ empty, ratio, tiles }: WorkAreaProps) {
  return (
    <section className="relative flex min-w-0 flex-1 items-center justify-center overflow-hidden bg-background">
      {empty ? (
        <>
          <div className="flex size-full items-center justify-center p-10">
            <DropZone big />
          </div>
          <ZoomControls zoom={null} />
        </>
      ) : (
        <CanvasView ratio={ratio} tiles={tiles} />
      )}
    </section>
  );
}
