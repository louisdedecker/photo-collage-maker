"use client";

import { useTranslations } from "next-intl";
import { TriangleAlertIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * ⚠ on a photo whose resolution at export is below the project DPI (M44), in the collage and in
 * the source pane; the tooltip gives its DPI: "Only 180 dpi at this size".
 */
export function LowResolutionBadge({ dpi, className }: { dpi: number; className?: string }) {
  const t = useTranslations("Project");
  const label = t("lowResolution", { dpi });
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      data-testid="low-resolution"
      data-dpi={dpi}
      className={cn(
        "flex size-5 items-center justify-center rounded-sm bg-warning text-warning-foreground shadow-sm",
        className,
      )}
    >
      <TriangleAlertIcon aria-hidden className="size-3.5" />
    </span>
  );
}
