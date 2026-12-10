import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowLeftIcon, Undo2Icon, DownloadIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { RearrangeButton } from "./rearrange-button";

type TopBarProps = {
  name: string;
  hasPhotos: boolean;
  /** Export is unavailable without a layout (M52). */
  hasLayout: boolean;
};

/** Project top bar (spec §4 Project screen). Undo rearrange and Export are placeholders until their tasks. */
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
        <Button variant="ghost" size="sm">
          <Undo2Icon aria-hidden />
          {t("undoRearrange")}
        </Button>
        <RearrangeButton disabled={!hasPhotos} />
        <Button size="sm" disabled={!hasLayout}>
          <DownloadIcon aria-hidden />
          {t("export")}
        </Button>
      </div>
    </header>
  );
}
