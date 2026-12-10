"use client";

import { useTranslations } from "next-intl";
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
};

/** Scrollable grid of every imported photo, thumbnails only (spec M26, M60). */
export function ThumbnailGrid({ photos, placed }: ThumbnailGridProps) {
  const t = useTranslations("Project");
  const inCollage = new Set(placed);
  const project = useProjectStore((s) => s.project);
  const versions = useProjectStore((s) => s.thumbnailVersions);

  return (
    <ul aria-label={t("thumbnailsLabel")} className="grid grid-cols-3 gap-1.5">
      {photos.map((photo) => (
        <li
          key={photo}
          data-placed={inCollage.has(photo) || undefined}
          className="group aspect-square overflow-hidden rounded-sm bg-muted"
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
        </li>
      ))}
    </ul>
  );
}
