"use client";

import { useTranslations } from "next-intl";
import { DownloadIcon, ImageDownIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { downloadUrl } from "@/lib/export/request";
import { useProjectStore } from "./project-store-provider";

/**
 * [Export] (M47–M52): turns into a progress bar while the server builds the JPG, then shows
 * "Exported <file>" with [Download], which saves the file through the browser. Unavailable without
 * a layout (M52).
 */
export function ExportButton({ disabled }: { disabled: boolean }) {
  const t = useTranslations("Project");
  const project = useProjectStore((s) => s.project);
  const exporting = useProjectStore((s) => s.exporting);
  const exported = useProjectStore((s) => s.exported);
  const failed = useProjectStore((s) => s.exportFailed);
  const exportCollage = useProjectStore((s) => s.exportCollage);

  return (
    <div className="flex items-center gap-2">
      <span aria-live="polite" className="flex items-center gap-2 text-xs">
        {exported ? (
          <>
            <span className="max-w-64 truncate">{t("exported", { file: exported })}</span>
            <a
              href={downloadUrl(project, exported)}
              download={exported}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <DownloadIcon aria-hidden />
              {t("download")}
            </a>
          </>
        ) : failed ? (
          <span className="text-destructive">{t("exportFailed")}</span>
        ) : null}
      </span>
      {exporting ? (
        <div className="flex h-7 w-32 flex-col justify-center gap-1 text-xs">
          <span aria-hidden>{t("exporting")}</span>
          <div
            role="progressbar"
            aria-label={t("exporting")}
            className="relative h-1.5 w-full overflow-hidden rounded-full bg-muted"
          >
            <div className="absolute inset-y-0 w-1/3 animate-[export-progress_1.2s_ease-in-out_infinite] rounded-full bg-primary motion-reduce:w-full motion-reduce:animate-none" />
          </div>
        </div>
      ) : (
        <Button size="sm" disabled={disabled} onClick={() => void exportCollage()}>
          <ImageDownIcon aria-hidden />
          {t("export")}
        </Button>
      )}
    </div>
  );
}
