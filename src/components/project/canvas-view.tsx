"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { ImagePlusIcon, MaximizeIcon, MinusIcon, PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { FIT, canZoomIn, canZoomOut, zoomIn, zoomOut, zoomPercent } from "@/lib/zoom";
import { Collage, type Tile } from "./collage";
import { useWorkAreaDrop } from "./library-drag";
import { useProjectStore } from "./project-store-provider";

type CanvasViewProps = {
  /** Canvas width ÷ height, from the project size. */
  ratio: number;
  /** The collage, or null while the collage is empty (empty canvas with [Add all photos], M30, M63). */
  tiles: readonly Tile[] | null;
  /** Every photo of the library, for [Add all photos] (M63). */
  library: readonly string[];
};

/** The white margin around the collage, on every side (M42). */
const MARGIN = "2.5rem";

/** Where the view's centre is, as fractions of the scrolled content. */
type Centre = { x: number; y: number };

/**
 * The collage canvas with its zoom (M42, M43): centred on white with a white margin and a very
 * soft shadow, fit to the work area at 100%; [−] / [+] step through the zoom levels and scroll
 * when the collage gets larger than the area, keeping the same point in the middle; [Fit] goes
 * back to 100%. With an empty collage: an empty canvas with [Add all photos] in its middle (M63).
 * Thumbnails dragged from the left pane drop anywhere on the work area (M64), outlined in blue.
 */
export function CanvasView({ ratio, tiles, library }: CanvasViewProps) {
  const t = useTranslations("Project");
  const [zoom, setZoom] = useState(FIT);
  const scroller = useRef<HTMLDivElement>(null);
  const centre = useRef<Centre | null>(null);
  // Crop mode (M40): the whole photo shows beyond the canvas edges too, up to the work area's edges.
  const cropping = useProjectStore((s) => s.cropping?.active === true);
  const addToCollage = useProjectStore((s) => s.addToCollage);
  const adding = useProjectStore((s) => s.adding);
  const drop = useWorkAreaDrop();
  const { setNodeRef: setDropRef } = drop;

  const changeZoom = (level: number) => {
    const el = scroller.current;
    if (el) {
      centre.current = {
        x: (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth,
        y: (el.scrollTop + el.clientHeight / 2) / el.scrollHeight,
      };
    }
    setZoom(level);
  };

  // After a zoom step: scroll so the point that was in the middle stays there.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !centre.current) return;
    el.scrollLeft = centre.current.x * el.scrollWidth - el.clientWidth / 2;
    el.scrollTop = centre.current.y * el.scrollHeight - el.clientHeight / 2;
    centre.current = null;
  }, [zoom]);

  return (
    <>
      <div
        ref={(el) => {
          scroller.current = el;
          setDropRef(el);
        }}
        data-testid="work-area-scroller"
        data-drop-target={drop.isOver || undefined}
        className={cn(
          "size-full overflow-auto [container-type:size]",
          drop.isOver && "ring-3 ring-interaction ring-inset",
        )}
      >
        {/*
          At least the area's size, so a small collage stays centred; grows with a large one. Clips
          (without scrolling) a photo in crop mode that sticks out of the canvas.
        */}
        <div
          className="flex min-h-full w-max min-w-full items-center justify-center overflow-clip"
          style={{ padding: MARGIN }}
        >
          <div
            role="figure"
            aria-label={t("canvasLabel")}
            data-ratio={ratio}
            data-zoom={zoom}
            className={cn(
              "relative shrink-0 shadow-[0_1px_12px_rgba(0,0,0,0.06)]",
              cropping ? "overflow-visible" : "overflow-hidden",
              tiles ? "bg-background" : "bg-muted",
            )}
            // Fit: the largest size at the project ratio inside the area minus the margin; times the zoom.
            style={{
              aspectRatio: ratio,
              width: `calc(min(100cqw - 2 * ${MARGIN}, ${ratio} * (100cqh - 2 * ${MARGIN})) * ${zoom})`,
            }}
          >
            {tiles ? (
              <Collage tiles={tiles} ratio={ratio} />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center">
                <Button disabled={adding || library.length === 0} aria-busy={adding || undefined} onClick={() => void addToCollage(library)}>
                  <ImagePlusIcon aria-hidden />
                  {t("addAll")}
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
      <ZoomControls
        zoom={zoom}
        onZoomOut={() => changeZoom(zoomOut(zoom))}
        onZoomIn={() => changeZoom(zoomIn(zoom))}
        onFit={() => changeZoom(FIT)}
      />
    </>
  );
}

type ZoomControlsProps = {
  /** Null while there is nothing to zoom (empty project): the controls show, disabled. */
  zoom: number | null;
  onZoomOut?: () => void;
  onZoomIn?: () => void;
  onFit?: () => void;
};

/** [−] / zoom level / [+] / [Fit] at the bottom right of the work area (M43). */
export function ZoomControls({ zoom, onZoomOut, onZoomIn, onFit }: ZoomControlsProps) {
  const t = useTranslations("Project");
  const level = zoom ?? FIT;
  return (
    <div className="absolute right-3 bottom-3 flex items-center gap-1 rounded-lg border bg-background p-0.5 shadow-xs">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t("zoomOut")}
        disabled={zoom === null || !canZoomOut(level)}
        onClick={onZoomOut}
      >
        <MinusIcon aria-hidden />
      </Button>
      <span data-testid="zoom-level" className="w-12 text-center font-mono text-xs tabular-nums">
        {t("zoomLevel", { percent: zoomPercent(level) })}
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t("zoomIn")}
        disabled={zoom === null || !canZoomIn(level)}
        onClick={onZoomIn}
      >
        <PlusIcon aria-hidden />
      </Button>
      <Button variant="ghost" size="sm" disabled={zoom === null} onClick={onFit}>
        <MaximizeIcon aria-hidden />
        {t("fit")}
      </Button>
    </div>
  );
}
