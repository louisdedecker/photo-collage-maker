"use client";

import { useTranslations } from "next-intl";
import { DownloadIcon, ImageDownIcon } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { downloadUrl } from "@/lib/export/request";
import { useProjectStore } from "./project-store-provider";

/** How long the "Exported …" toast stays (M50). */
const TOAST_MS = 10_000;

/**
 * [Export] (M47–M52): turns into a progress bar while the server builds the JPG, then is back to
 * [Export]; a toast at the bottom right shows "Exported <file>" for ~10 s with [Download], which
 * saves the file through the browser (M50). Unavailable without a layout (M52).
 */
export function ExportButton({ disabled }: { disabled: boolean }) {
  const t = useTranslations("Project");
  const project = useProjectStore((s) => s.project);
  const exporting = useProjectStore((s) => s.exporting);
  const failed = useProjectStore((s) => s.exportFailed);
  const exportCollage = useProjectStore((s) => s.exportCollage);

  async function run() {
    const file = await exportCollage();
    if (!file) return;
    toast(t("exported", { file }), {
      duration: TOAST_MS,
      action: (
        <a
          href={downloadUrl(project, file)}
          download={file}
          className={buttonVariants({ variant: "outline", size: "sm", className: "ml-auto" })}
        >
          <DownloadIcon aria-hidden />
          {t("download")}
        </a>
      ),
    });
  }

  const button = exporting ? (
    <div className="flex h-7 w-32 flex-col justify-center gap-1 text-xs">
      <span aria-hidden>{t("exporting")}</span>
      <div role="progressbar" aria-label={t("exporting")} className="relative h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div className="absolute inset-y-0 w-1/3 animate-[export-progress_1.2s_ease-in-out_infinite] rounded-full bg-primary motion-reduce:w-full motion-reduce:animate-none" />
      </div>
    </div>
  ) : (
    <Button size="sm" disabled={disabled} onClick={() => void run()}>
      <ImageDownIcon aria-hidden />
      {t("export")}
    </Button>
  );

  return (
    <div className="flex items-center gap-2">
      <span aria-live="polite" className="text-xs text-destructive">
        {failed && !exporting ? t("exportFailed") : null}
      </span>
      {button}
    </div>
  );
}
