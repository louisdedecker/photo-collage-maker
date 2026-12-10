import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowLeftIcon, Undo2Icon, WandSparklesIcon, DownloadIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";

/** Project top bar (spec §4 Project screen). Buttons are placeholders until their tasks. */
export function TopBar({ name }: { name: string }) {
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
          {t("undoArrange")}
        </Button>
        <Button variant="outline" size="sm">
          <WandSparklesIcon aria-hidden />
          {t("autoArrange")}
        </Button>
        <Button size="sm">
          <DownloadIcon aria-hidden />
          {t("export")}
        </Button>
      </div>
    </header>
  );
}
