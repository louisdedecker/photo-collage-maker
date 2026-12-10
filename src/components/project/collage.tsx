"use client";

import { useCallback, useId, useMemo, useState } from "react";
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
import { TriangleAlertIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { useProjectStore } from "./project-store-provider";
import { swapTiles } from "./swap-tiles";
import { thumbnailUrl } from "./thumbnail-grid";

/** Where the whole thumbnail sits relative to its frame (fractions of the frame), see `imageBox`. */
export type TileImage = { left: number; top: number; width: number; height: number };

/**
 * One photo of the collage: its frame as fractions of the canvas, and its thumbnail's box in it.
 * `overCrop`: the share of the photo cropped away, only when above ~10% (M39).
 */
export type Tile = { id: string; x: number; y: number; w: number; h: number; image: TileImage; overCrop?: number };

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
 * An over-cropped photo shows a warning with its crop % (M39).
 * The frame of the photo hovered in the source pane is highlighted (M27). A photo dragged onto
 * another (mouse, or Space and the arrow keys) swaps the two (M36): the target gets a blue
 * outline; on drop the two exchange frames at once, then the rebuilt layout moves the frames
 * around them, gliding.
 */
export function Collage({ tiles, ratio }: { tiles: readonly Tile[]; ratio: number }) {
  const t = useTranslations("Project");
  const swap = useProjectStore((s) => s.swap);
  const swapping = useProjectStore((s) => s.swapping);
  const animate = useProjectStore((s) => s.animateFrames);
  const [dragging, setDragging] = useState<string | null>(null);
  // A small move before a drag starts, so a click or double-click stays a click.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );
  // A stable id: dnd-kit's own counter differs between the server and the browser render.
  const id = useId();

  const shown = useMemo(
    () => (swapping ? swapTiles(tiles, swapping[0], swapping[1], ratio) : tiles),
    [tiles, swapping, ratio],
  );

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
          glide={animate && tile.id !== (dragging ?? swapping?.[0])}
          dragging={dragging}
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
};

/** One frame: draggable onto another frame, and a drop target for the others (M36). */
function CollageTile({ tile, glide, dragging }: CollageTileProps) {
  const t = useTranslations("Project");
  const project = useProjectStore((s) => s.project);
  const versions = useProjectStore((s) => s.thumbnailVersions);
  const hovered = useProjectStore((s) => s.hovered);
  const { id, x, y, w, h, image, overCrop } = tile;
  const drag = useDraggable({ id, attributes: { roleDescription: t("photoRole") } });
  const target = useDroppable({ id });
  const lifted = dragging === id;
  const dropTarget = target.isOver && dragging !== null && !lifted;
  const offset = drag.transform;
  const { setNodeRef: setDragRef } = drag;
  const { setNodeRef: setDropRef } = target;
  const ref = useCallback(
    (node: HTMLElement | null) => {
      setDragRef(node);
      setDropRef(node);
    },
    [setDragRef, setDropRef],
  );

  return (
    <div
      ref={ref}
      data-photo={id}
      data-highlighted={hovered === id || undefined}
      data-drop-target={dropTarget || undefined}
      className={cn(
        "absolute touch-none overflow-hidden outline-none select-none focus-visible:z-10 focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset",
        lifted ? "z-20 cursor-grabbing opacity-80 shadow-lg" : "cursor-grab",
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
      {...drag.listeners}
    >
      {/* Thumbnails are already ~800 px: no image optimisation needed. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={thumbnailUrl(project, id, versions[id])}
        alt={id}
        decoding="async"
        draggable={false}
        className={cn("absolute max-w-none", glide && GLIDE)}
        style={{
          left: percent(image.left),
          top: percent(image.top),
          width: percent(image.width),
          height: percent(image.height),
        }}
      />
      {overCrop !== undefined && (
        <span
          data-testid="over-crop"
          className="pointer-events-none absolute top-1.5 left-1.5 flex items-center gap-1 rounded-sm bg-amber-400 px-1.5 py-0.5 text-xs font-medium text-amber-950 tabular-nums shadow-sm"
        >
          <TriangleAlertIcon aria-hidden className="size-3.5" />
          {t("overCrop", { crop: overCrop })}
        </span>
      )}
      {/*
        The hovered thumbnail's frame (M27) and the drop target (M36): a light veil and an inset blue
        outline. The target's is drawn above the dragged photo (z-30 over its z-20), clipped to the target.
      */}
      {(hovered === id || dropTarget) && (
        <div
          aria-hidden
          className={cn("absolute inset-0 bg-white/25 ring-3 ring-blue-500 ring-inset", dropTarget && "z-30")}
        />
      )}
    </div>
  );
}
