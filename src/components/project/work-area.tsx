import { useTranslations } from "next-intl";
import { MinusIcon, PlusIcon, MaximizeIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Work area: placeholder canvas and zoom controls (spec §4, M42, M43). */
export function WorkArea() {
  const t = useTranslations("Project");

  return (
    <section className="relative flex min-w-0 flex-1 items-center justify-center overflow-hidden bg-white p-10">
      <div
        role="img"
        aria-label={t("canvasLabel")}
        className="aspect-[4/3] max-h-full w-full max-w-3xl bg-muted shadow-[0_1px_12px_rgba(0,0,0,0.06)]"
      />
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
