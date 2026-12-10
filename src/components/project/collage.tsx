"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type PointerEvent } from "react";
import { useTranslations } from "next-intl";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  pointerWithin,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
} from "@dnd-kit/core";
import { TriangleAlertIcon, XIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { dragImage } from "./crop-image";
import { useProjectStore } from "./project-store-provider";
import { swapTiles } from "./swap-tiles";
import { LowResolutionBadge } from "./low-resolution-badge";
import { thumbnailUrl } from "./thumbnail-grid";

/** Where the whole thumbnail sits relative to its frame (fractions of the frame), see `imageBox`. */
export type TileImage = { left: number; top: number; width: number; height: number };

/**
 * One photo of the collage: its frame as fractions of the canvas, and its thumbnail's box in it.
 * `overCrop`: the share of the photo cropped away, only when above 15% (M39).
 * `lowDpi`: the photo's resolution at export, only when below the project DPI (M44).
 */
export type Tile = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  image: TileImage;
  overCrop?: number;
  lowDpi?: number;
};

const percent = (value: number) => `${value * 100}%`;

/** The photo under the pointer; with the keyboard (no pointer), the frame closest to the dragged one. */
const underPointer: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  return hits.length > 0 ? hits : closestCenter(args);
};

/** Frames glide to their new places after a swap (M36); none with reduced motion. */
const GLIDE = "transition-[left,top,width,height] duration-300 ease-out motion-reduce:transition-none";

/**
 * The collage drawn from thumbnails (M42): each frame shows exactly the part of the photo the
 * layout picked (frames and source rectangles, Task 3), edge to edge, no gaps. Fills its parent.
 * An over-cropped photo shows a warning with its crop % (M39); a photo below the project DPI at
 * export shows ⚠ with its DPI as tooltip (M44).
 * The frame of the photo hovered in the source pane is highlighted (M27). A photo dragged onto
 * another (mouse, or Space and the arrow keys) swaps the two (M36): the target gets a blue
 * outline; on drop the two exchange frames at once, then the rebuilt layout moves the frames
 * around them, gliding.
 * Double-clicking a photo enters crop mode (M40): the whole photo shows, faded outside its frame,
 * and a drag moves it inside the frame, never leaving a gap; each drag is saved (M41, M46).
 * Enter or a click outside ends crop mode. No swaps meanwhile.
 * Hovering a photo shows × on it: a click takes it out of the collage at once (M62).
 */
export function Collage({ tiles, ratio }: { tiles: readonly Tile[]; ratio: number }) {
  const t = useTranslations("Project");
  const swap = useProjectStore((s) => s.swap);
  const swapping = useProjectStore((s) => s.swapping);
  const animate = useProjectStore((s) => s.animateFrames);
  const cropping = useProjectStore((s) => s.cropping);
  const [dragging, setDragging] = useState<string | null>(null);
  // A small move before a drag starts, so a click or double-click stays a click.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );
  // A stable id: dnd-kit's own counter differs between the server and the browser render.
  const id = useId();

  const shown = useMemo(() => {
    const swapped = swapping ? swapTiles(tiles, swapping[0], swapping[1], ratio) : tiles;
    // The photo in crop mode where it was dragged to, until its crop is saved.
    return cropping ? swapped.map((t) => (t.id === cropping.photo ? { ...t, image: cropping.image } : t)) : swapped;
  }, [tiles, swapping, ratio, cropping]);

  const announcements: Announcements = {
    onDragStart: ({ active }) => t("dragStart", { photo: String(active.id) }),
    onDragOver: ({ active, over }) =>
      over && over.id !== active.id
        ? t("dragOver", { photo: String(active.id), target: String(over.id) })
        : t("dragOverNone", { photo: String(active.id) }),
    onDragEnd: ({ active, over }) =>
      over && over.id !== active.id
        ? t("dragEnd", { photo: String(active.id), target: String(over.id) })
        : t("dragEndNone", { photo: String(active.id) }),
    onDragCancel: ({ active }) => t("dragCancel", { photo: String(active.id) }),
  };

  const drop = ({ active, over }: DragEndEvent) => {
    setDragging(null);
    if (over && over.id !== active.id) void swap(String(active.id), String(over.id));
  };

  return (
    <DndContext
      id={id}
      sensors={sensors}
      collisionDetection={underPointer}
      accessibility={{ announcements, screenReaderInstructions: { draggable: t("dragInstructions") } }}
      onDragStart={({ active }) => setDragging(String(active.id))}
      onDragEnd={drop}
      onDragCancel={() => setDragging(null)}
    >
      {shown.map((tile) => (
        <CollageTile
          key={tile.id}
          tile={tile}
          // The dropped photo lands where it was let go; the others glide.
          glide={animate && tile.id !== (dragging ?? swapping?.[0]) && tile.id !== cropping?.photo}
          dragging={dragging}
          cropMode={cropping?.active === true && cropping.photo === tile.id}
          locked={cropping?.active === true}
        />
      ))}
    </DndContext>
  );
}

type CollageTileProps = {
  tile: Tile;
  /** The frame glides to its new place (after a swap). */
  glide: boolean;
  /** The photo being dragged, or null. */
  dragging: string | null;
  /** This photo is in crop mode (M40). */
  cropMode: boolean;
  /** A photo is in crop mode: no swaps. */
  locked: boolean;
};

/** Where a crop drag started: the pointer, the photo's box, and the frame's size on screen. */
type CropDrag = { pointer: number; x: number; y: number; image: TileImage; width: number; height: number; moved: boolean };

/** One frame: draggable onto another frame, and a drop target for the others (M36). */
function CollageTile({ tile, glide, dragging, cropMode, locked }: CollageTileProps) {
  const t = useTranslations("Project");
  const project = useProjectStore((s) => s.project);
  const versions = useProjectStore((s) => s.thumbnailVersions);
  const hovered = useProjectStore((s) => s.hovered);
  const startCrop = useProjectStore((s) => s.startCrop);
  const moveCrop = useProjectStore((s) => s.moveCrop);
  const saveCrop = useProjectStore((s) => s.saveCrop);
  const endCrop = useProjectStore((s) => s.endCrop);
  const removeFromCollage = useProjectStore((s) => s.removeFromCollage);
  const takingOut = useProjectStore((s) => s.takingOut);
  const { id, x, y, w, h, image, overCrop, lowDpi } = tile;
  const drag = useDraggable({ id, disabled: locked, attributes: { roleDescription: t("photoRole") } });
  const target = useDroppable({ id });
  const lifted = dragging === id;
  const dropTarget = target.isOver && dragging !== null && !lifted;
  const offset = drag.transform;
  const { setNodeRef: setDragRef } = drag;
  const { setNodeRef: setDropRef } = target;
  const node = useRef<HTMLElement | null>(null);
  const ref = useCallback(
    (el: HTMLElement | null) => {
      node.current = el;
      setDragRef(el);
      setDropRef(el);
    },
    [setDragRef, setDropRef],
  );
  const cropDrag = useRef<CropDrag | null>(null);

  // Crop mode ends with Enter or a pointer pressed anywhere outside this photo (M40).
  useEffect(() => {
    if (!cropMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        endCrop();
      }
    };
    const onPointer = (e: globalThis.PointerEvent) => {
      if (!node.current?.contains(e.target as Node)) endCrop();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer, true);
    };
  }, [cropMode, endCrop]);

  const cropHandlers = cropMode
    ? {
        onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
          if (e.button !== 0 || cropDrag.current) return;
          const frame = e.currentTarget.getBoundingClientRect();
          e.currentTarget.setPointerCapture(e.pointerId);
          cropDrag.current = {
            pointer: e.pointerId,
            x: e.clientX,
            y: e.clientY,
            image,
            width: frame.width,
            height: frame.height,
            moved: false,
          };
        },
        onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
          const start = cropDrag.current;
          if (!start || start.pointer !== e.pointerId) return;
          start.moved = true;
          moveCrop(dragImage(start.image, (e.clientX - start.x) / start.width, (e.clientY - start.y) / start.height));
        },
        onPointerUp: (e: PointerEvent<HTMLDivElement>) => {
          const start = cropDrag.current;
          if (!start || start.pointer !== e.pointerId) return;
          cropDrag.current = null;
          if (start.moved) void saveCrop();
        },
        onPointerCancel: () => {
          cropDrag.current = null;
        },
      }
    : { onDoubleClick: () => startCrop(id, image), ...(locked ? {} : drag.listeners) };
  const imageStyle = {
    left: percent(image.left),
    top: percent(image.top),
    width: percent(image.width),
    height: percent(image.height),
  };
  const src = thumbnailUrl(project, id, versions[id]);

  return (
    <div
      ref={ref}
      data-photo={id}
      // Named after the photo only, not its badges and × inside.
      aria-label={id}
      data-highlighted={hovered === id || undefined}
      data-drop-target={dropTarget || undefined}
      data-crop-mode={cropMode || undefined}
      aria-busy={takingOut === id || undefined}
      className={cn(
        "group absolute touch-none outline-none select-none focus-visible:z-10 focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset",
        // In crop mode the whole photo shows, faded beyond the frame, above the other photos.
        cropMode ? "z-40 cursor-move overflow-visible" : "overflow-hidden",
        !cropMode && (lifted ? "z-20 cursor-grabbing opacity-80 shadow-lg" : locked ? "cursor-default" : "cursor-grab"),
        glide && GLIDE,
      )}
      // 1px wider and taller: frame edges fall between pixels, and the anti-aliased seams would let
      // the background show through. The canvas clips the overlap at its own edges.
      style={{
        left: percent(x),
        top: percent(y),
        width: `calc(${percent(w)} + 1px)`,
        height: `calc(${percent(h)} + 1px)`,
        transform: offset ? `translate3d(${offset.x}px, ${offset.y}px, 0)` : undefined,
      }}
      {...drag.attributes}
      {...cropHandlers}
    >
      {cropMode && (
        // The whole photo, faded outside the frame (M40).
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          aria-hidden
          draggable={false}
          data-testid="crop-full"
          className="pointer-events-none absolute max-w-none opacity-40"
          style={imageStyle}
        />
      )}
      <div className={cn("absolute inset-0 overflow-hidden", cropMode && "shadow-[0_0_0_2px_var(--interaction),0_2px_12px_rgba(0,0,0,0.35)]")}>
        {/* Thumbnails are already ~800 px: no image optimisation needed. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={id}
          decoding="async"
          draggable={false}
          className={cn("absolute max-w-none", glide && GLIDE)}
          style={imageStyle}
        />
      </div>
      {(overCrop !== undefined || lowDpi !== undefined) && (
        <div className="pointer-events-none absolute top-1.5 left-1.5 flex items-center gap-1">
          {lowDpi !== undefined && <LowResolutionBadge dpi={lowDpi} className="pointer-events-auto" />}
          {overCrop !== undefined && (
            <span
              data-testid="over-crop"
              title={t("overCropTooltip", { crop: overCrop })}
              className="pointer-events-auto flex items-center gap-1 rounded-sm bg-warning px-1.5 py-0.5 text-xs font-medium text-warning-foreground tabular-nums shadow-sm"
            >
              <TriangleAlertIcon aria-hidden className="size-3.5" />
              {t("overCrop", { crop: overCrop })}
            </span>
          )}
        </div>
      )}
      {/*
        The hovered thumbnail's frame (M27) and the drop target (M36): a light veil and an inset blue
        outline. The target's is drawn above the dragged photo (z-30 over its z-20), clipped to the target.
      */}
      {!cropMode && !locked && dragging === null && (
        // × on the hovered photo (M62): out of the collage at once, no question; it stays in the library.
        <button
          type="button"
          aria-label={t("removeFromCollage", { name: id })}
          disabled={takingOut !== null}
          // Its own click: no swap drag, no crop mode.
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          onClick={() => void removeFromCollage(id)}
          className="absolute top-1.5 right-1.5 z-30 flex size-6 items-center justify-center rounded-full bg-black/70 text-white opacity-0 outline-none transition-opacity group-hover:opacity-100 hover:bg-black/85 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none [@media(hover:none)]:opacity-100"
        >
          <XIcon aria-hidden className="size-4" />
        </button>
      )}
      {!cropMode && (hovered === id || dropTarget) && (
        <div
          aria-hidden
          className={cn("absolute inset-0 bg-white/25 ring-3 ring-interaction ring-inset", dropTarget && "z-30")}
        />
      )}
    </div>
  );
}
