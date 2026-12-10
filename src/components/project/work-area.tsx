import { useTranslations } from "next-intl";
import { MinusIcon, PlusIcon, MaximizeIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Collage, type Tile } from "./collage";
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
 * Work area (spec §4, M42): the collage at the project ratio, centred on white with a soft shadow,
 * fit to the area; an empty canvas when there is no layout yet (M30). Zoom controls are still
 * placeholders (Task 15).
 */
export function WorkArea({ empty, ratio, tiles }: WorkAreaProps) {
  const t = useTranslations("Project");

  return (
    <section className="relative flex min-w-0 flex-1 items-center justify-center overflow-hidden bg-white p-10">
      {empty ? (
        <DropZone big />
      ) : (
        // The canvas takes the largest size at the project ratio that fits the area.
        <div className="flex size-full items-center justify-center [container-type:size]">
          <div
            role="figure"
            aria-label={t("canvasLabel")}
            data-ratio={ratio}
            className={cn(
              "relative shrink-0 overflow-hidden shadow-[0_1px_12px_rgba(0,0,0,0.06)]",
              tiles ? "bg-white" : "bg-muted",
            )}
            style={{ aspectRatio: ratio, width: `min(100cqw, ${ratio} * 100cqh)` }}
          >
            {tiles && <Collage tiles={tiles} />}
          </div>
        </div>
      )}
      <div className="absolute right-3 bottom-3 flex items-center gap-1 rounded-lg border bg-background p-0.5 shadow-xs">
        <Button variant="ghost" size="icon-sm" aria-label={t("zoomOut")}>
          <MinusIcon aria-hidden />
        </Button>
        <span className="w-12 text-center font-mono text-xs tabular-nums">
          {t("zoomLevel", { percent: 100 })}
        </span>
        <Button variant="ghost" size="icon-sm" aria-label={t("zoomIn")}>
          <PlusIcon aria-hidden />
        </Button>
        <Button variant="ghost" size="sm">
          <MaximizeIcon aria-hidden />
          {t("fit")}
        </Button>
      </div>
    </section>
  );
}
