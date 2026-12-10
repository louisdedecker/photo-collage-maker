"use client";

import { useId, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from "@dnd-kit/core";
import { useProjectStore } from "./project-store-provider";
import { photosToAdd } from "./selection";
import { thumbnailUrl } from "./thumbnail-grid";

/** The work area's drop target for thumbnails dragged from the left pane. */
export const WORK_AREA_DROP = "work-area";

type LibraryDragProps = {
  /** Every photo of the library, in grid order. */
  photos: readonly string[];
  /** The photos in the collage: they can't be added again. */
  placed: readonly string[];
  children: ReactNode;
};

/**
 * Dragging thumbnails from the left pane onto the work area (M64, M65), with dnd-kit (mouse, or
 * Space and the arrow keys): adds the dragged photo, or every selected photo not in the collage
 * yet when it is part of the selection. They go where they fit best, not where they were dropped.
 * Wraps the left pane and the work area; the collage's own swap drag has its own context inside.
 */
export function LibraryDrag({ photos, placed, children }: LibraryDragProps) {
  const t = useTranslations("Project");
  const project = useProjectStore((s) => s.project);
  const versions = useProjectStore((s) => s.thumbnailVersions);
  const selected = useProjectStore((s) => s.selected);
  const add = useProjectStore((s) => s.addToCollage);
  const [dragging, setDragging] = useState<string | null>(null);
  // A small move before a drag starts, so a click or double-click stays a click.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor),
  );
  // A stable id: dnd-kit's own counter differs between the server and the browser render.
  const id = useId();

  const onTarget = (over: { id: unknown } | null) => over?.id === WORK_AREA_DROP;
  const announcements: Announcements = {
    onDragStart: ({ active }) => t("libraryDragStart", { photo: String(active.id) }),
    onDragOver: ({ active, over }) =>
      t(onTarget(over) ? "libraryDragOver" : "libraryDragOverNone", { photo: String(active.id) }),
    onDragEnd: ({ active, over }) =>
      t(onTarget(over) ? "libraryDragEnd" : "libraryDragEndNone", { photo: String(active.id) }),
    onDragCancel: ({ active }) => t("libraryDragCancel", { photo: String(active.id) }),
  };

  const drop = ({ active, over }: DragEndEvent) => {
    setDragging(null);
    if (!onTarget(over)) return;
    const toAdd = photosToAdd(String(active.id), selected, new Set(placed), photos);
    if (toAdd.length > 0) void add(toAdd);
  };

  const count = dragging && selected.includes(dragging) ? photosToAdd(dragging, selected, new Set(placed), photos).length : 1;

  return (
    <DndContext
      id={id}
      sensors={sensors}
      accessibility={{ announcements, screenReaderInstructions: { draggable: t("libraryDragInstructions") } }}
      onDragStart={({ active }) => setDragging(String(active.id))}
      onDragEnd={drop}
      onDragCancel={() => setDragging(null)}
    >
      {children}
      <DragOverlay dropAnimation={null}>
        {dragging ? (
          <div className="relative size-20 cursor-grabbing overflow-hidden rounded-sm shadow-lg ring-2 ring-interaction">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={thumbnailUrl(project, dragging, versions[dragging])} alt="" className="size-full object-cover" />
            {count > 1 && (
              <span className="absolute right-1 bottom-1 rounded-full bg-interaction px-1.5 font-mono text-xs text-white tabular-nums">
                {count}
              </span>
            )}
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

/** The work area as a drop target for thumbnails; `isOver` while one is dragged over it. */
export function useWorkAreaDrop() {
  return useDroppable({ id: WORK_AREA_DROP });
}
