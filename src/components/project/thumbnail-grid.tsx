"use client";

import { useEffect, type MouseEvent } from "react";
import { useTranslations } from "next-intl";
import { useDraggable } from "@dnd-kit/core";
import { XIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { LowResolutionBadge } from "./low-resolution-badge";
import { useProjectStore } from "./project-store-provider";
import type { SelectMode } from "./selection";

/** The URL of a photo's thumbnail; `version` changes when the photo is overwritten (M23). */
export function thumbnailUrl(project: string, photo: string, version = 0): string {
  const url = `/api/projects/${encodeURIComponent(project)}/thumbnails/${encodeURIComponent(photo)}`;
  return version ? `${url}?v=${version}` : url;
}

type ThumbnailGridProps = {
  photos: readonly string[];
  /** Photos in the collage: greyed out, the others at full colour (M60). */
  placed: readonly string[];
  /** Placed photos below the project DPI at export, with their DPI (M44). */
  lowResolution: Readonly<Record<string, number>>;
};

/** Click: one; Cmd-click (Ctrl-click): toggle one; Shift-click: a range (M65). */
const modeOf = (e: MouseEvent): SelectMode => (e.shiftKey ? "range" : e.metaKey || e.ctrlKey ? "toggle" : "single");

/**
 * Scrollable grid of every imported photo, the library (spec M26, M60). Hovering (or focusing) a
 * thumbnail highlights its frame in the collage and shows × to delete it (M27, M28). A photo
 * below the project DPI at export shows ⚠ with its DPI as tooltip (M44). Click, Cmd-click and
 * Shift-click select thumbnails, outlined in blue; Escape clears the selection (M65). A
 * double-click adds a photo not in the collage; a drag onto the work area adds it, or the whole
 * selection (M64, M65).
 */
export function ThumbnailGrid({ photos, placed, lowResolution }: ThumbnailGridProps) {
  const t = useTranslations("Project");
  const inCollage = new Set(placed);
  const selected = new Set(useProjectStore((s) => s.selected));
  const clearSelection = useProjectStore((s) => s.clearSelection);
  const hasSelection = selected.size > 0;

  // Escape clears the selection (M65).
  useEffect(() => {
    if (!hasSelection) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) clearSelection();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [hasSelection, clearSelection]);

  return (
    <ul aria-label={t("thumbnailsLabel")} className="grid grid-cols-3 gap-1.5">
      {photos.map((photo) => (
        <Thumbnail
          key={photo}
          photo={photo}
          photos={photos}
          placed={inCollage.has(photo)}
          selected={selected.has(photo)}
          lowDpi={lowResolution[photo]}
        />
      ))}
    </ul>
  );
}

type ThumbnailProps = {
  photo: string;
  /** The grid's photos, for a Shift-click range. */
  photos: readonly string[];
  placed: boolean;
  selected: boolean;
  lowDpi?: number;
};

function Thumbnail({ photo, photos, placed, selected, lowDpi }: ThumbnailProps) {
  const t = useTranslations("Project");
  const project = useProjectStore((s) => s.project);
  const version = useProjectStore((s) => s.thumbnailVersions[photo]);
  const hover = useProjectStore((s) => s.hover);
  const askRemove = useProjectStore((s) => s.askRemove);
  const removing = useProjectStore((s) => s.removing);
  const select = useProjectStore((s) => s.select);
  const add = useProjectStore((s) => s.addToCollage);
  // A photo in the collage can't be added again (M64).
  const { setNodeRef, attributes, listeners, isDragging } = useDraggable({
    id: photo,
    disabled: placed,
    attributes: { roleDescription: t("thumbnailRole") },
  });

  return (
    <li
      data-thumbnail={photo}
      data-placed={placed || undefined}
      data-selected={selected || undefined}
      aria-busy={removing === photo || undefined}
      className={cn(
        "group relative aspect-square rounded-sm bg-muted aria-busy:opacity-50",
        selected && "ring-2 ring-interaction ring-offset-1 ring-offset-panel",
      )}
      onPointerEnter={() => hover(photo)}
      onPointerLeave={() => hover(null)}
      onFocus={() => hover(photo)}
      onBlur={() => hover(null)}
    >
      <div
        ref={setNodeRef}
        className={cn(
          "size-full overflow-hidden rounded-sm outline-none select-none focus-visible:ring-3 focus-visible:ring-ring",
          isDragging && "opacity-50",
          !placed && "cursor-grab",
        )}
        onClick={(e) => select(photo, modeOf(e), photos)}
        onDoubleClick={() => {
          if (!placed) void add([photo]);
        }}
        {...attributes}
        // Not in the collage: draggable onto the work area. In it: still a button, to select it.
        {...(placed ? { "aria-disabled": undefined } : listeners)}
        role="button"
        // Selected or not (M65); dnd-kit's own aria-pressed (picked up) is overridden.
        aria-pressed={selected}
      >
        {/* Thumbnails are already ~800 px: no image optimisation needed. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={thumbnailUrl(project, photo, version)}
          alt={photo}
          title={photo}
          loading="lazy"
          decoding="async"
          draggable={false}
          width={86}
          height={86}
          className="size-full object-cover transition-opacity motion-reduce:transition-none group-data-[placed]:opacity-40 group-data-[placed]:grayscale"
        />
      </div>
      {lowDpi !== undefined && <LowResolutionBadge dpi={lowDpi} className="absolute bottom-1 left-1" />}
      <button
        type="button"
        aria-label={t("removePhoto", { name: photo })}
        disabled={removing !== null}
        onClick={() => askRemove(photo)}
        className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-black/70 text-white opacity-0 outline-none transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 hover:bg-destructive focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none [@media(hover:none)]:opacity-100"
      >
        <XIcon aria-hidden className="size-3.5" />
      </button>
    </li>
  );
}
