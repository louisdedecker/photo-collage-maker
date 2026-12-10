import Link from "next/link";
import Image from "next/image";
import { useFormatter, useTranslations } from "next-intl";
import { ArrowLeftIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { Settings } from "@/lib/storage";
import { ExportButton } from "./export-button";
import { RearrangeButton } from "./rearrange-button";
import { UndoRearrangeButton } from "./undo-rearrange-button";

type TopBarProps = {
  name: string;
  /** The export size for the summary "64×48 cm · 300 dpi" (S3). */
  size: Pick<Settings, "width" | "height" | "unit" | "dpi">;
  /** Photos in the collage, ending the summary "· 12 photos used" (S4). */
  photosUsed: number;
  /** Rearrange and Export are unavailable while the collage is empty (M31, M52). */
  hasLayout: boolean;
};

/** Project top bar (spec §4 Project screen): back, name, size, [Undo rearrange], [Rearrange], [Export]. */
export function TopBar({ name, size, photosUsed, hasLayout }: TopBarProps) {
  const t = useTranslations();
  const format = useFormatter();

  return (
    <header className="flex items-center gap-3 border-b px-3 py-2">
      <Image src="/logo.png" alt="" width={24} height={24} priority className="shrink-0 rounded-md" />
      <Link href="/" className={buttonVariants({ variant: "ghost", size: "sm" })}>
        <ArrowLeftIcon aria-hidden />
        {t("Project.backToProjects")}
      </Link>
      <h1 className="min-w-0 truncate text-base font-semibold">{name}</h1>
      {/* Numbers in mono so they line up (S2); updated by the page refresh after each settings or collage change. */}
      <span data-testid="size-summary" className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
        {t("Project.sizeSummary", {
          width: format.number(size.width),
          height: format.number(size.height),
          unit: t(`Settings.units.${size.unit}`),
          dpi: format.number(size.dpi),
          photos: photosUsed,
        })}
      </span>
      <div className="ml-auto flex items-center gap-2">
        <UndoRearrangeButton />
        <RearrangeButton disabled={!hasLayout} />
        <ExportButton disabled={!hasLayout} />
      </div>
    </header>
  );
}
