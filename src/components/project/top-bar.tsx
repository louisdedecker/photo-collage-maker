import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowLeftIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { ExportButton } from "./export-button";
import { RearrangeButton } from "./rearrange-button";
import { UndoRearrangeButton } from "./undo-rearrange-button";

type TopBarProps = {
  name: string;
  hasPhotos: boolean;
  /** Export is unavailable without a layout (M52). */
  hasLayout: boolean;
};

/** Project top bar (spec §4 Project screen): back, name, size, [Undo rearrange], [Rearrange], [Export]. */
export function TopBar({ name, hasPhotos, hasLayout }: TopBarProps) {
  const t = useTranslations("Project");

  return (
    <header className="flex items-center gap-3 border-b px-3 py-2">
      <Link href="/" className={buttonVariants({ variant: "ghost", size: "sm" })}>
        <ArrowLeftIcon aria-hidden />
        {t("backToProjects")}
      </Link>
      <h1 className="min-w-0 truncate text-base font-semibold">{name}</h1>
      <span className="font-mono text-xs text-muted-foreground">
        {t("sizeSummary", { width: 64, height: 48, unit: "cm", dpi: 300 })}
      </span>
      <div className="ml-auto flex items-center gap-2">
        <UndoRearrangeButton />
        <RearrangeButton disabled={!hasPhotos} />
        <ExportButton disabled={!hasLayout} />
      </div>
    </header>
  );
}
