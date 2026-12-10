"use client";

import { useTranslations } from "next-intl";
import { XIcon } from "lucide-react";
import { LowResolutionBadge } from "./low-resolution-badge";
import { useProjectStore } from "./project-store-provider";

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

/**
 * Scrollable grid of every imported photo, thumbnails only (spec M26, M60). Hovering (or focusing)
 * a thumbnail highlights its frame in the collage and shows × to remove it (M27, M28). A photo
 * below the project DPI at export shows ⚠ with its DPI as tooltip (M44).
 */
export function ThumbnailGrid({ photos, placed, lowResolution }: ThumbnailGridProps) {
  const t = useTranslations("Project");
  const inCollage = new Set(placed);
  const project = useProjectStore((s) => s.project);
  const versions = useProjectStore((s) => s.thumbnailVersions);
  const hover = useProjectStore((s) => s.hover);
  const askRemove = useProjectStore((s) => s.askRemove);
  const removing = useProjectStore((s) => s.removing);

  return (
    <ul aria-label={t("thumbnailsLabel")} className="grid grid-cols-3 gap-1.5">
      {photos.map((photo) => (
        <li
          key={photo}
          data-placed={inCollage.has(photo) || undefined}
          aria-busy={removing === photo || undefined}
          className="group relative aspect-square overflow-hidden rounded-sm bg-muted aria-busy:opacity-50"
          onPointerEnter={() => hover(photo)}
          onPointerLeave={() => hover(null)}
          onFocus={() => hover(photo)}
          onBlur={() => hover(null)}
        >
          {/* Thumbnails are already ~800 px: no image optimisation needed. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={thumbnailUrl(project, photo, versions[photo])}
            alt={photo}
            title={photo}
            loading="lazy"
            decoding="async"
            width={86}
            height={86}
            className="size-full object-cover transition-opacity motion-reduce:transition-none group-data-[placed]:opacity-40 group-data-[placed]:grayscale"
          />
          {lowResolution[photo] !== undefined && (
            <LowResolutionBadge dpi={lowResolution[photo]} className="absolute bottom-1 left-1" />
          )}
          <button
            type="button"
            aria-label={t("removePhoto", { name: photo })}
            disabled={removing !== null}
            onClick={() => askRemove(photo)}
            className="absolute top-1 right-1 flex size-5 items-center justify-center rounded-full bg-black/70 text-white opacity-0 outline-none transition-opacity group-hover:opacity-100 hover:bg-destructive focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none [@media(hover:none)]:opacity-100"
          >
            <XIcon aria-hidden className="size-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}
