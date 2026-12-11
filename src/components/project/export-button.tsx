"use client";

import { useTranslations } from "next-intl";
import { DownloadIcon, ImageDownIcon } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { downloadUrl } from "@/lib/export/request";
import { useProjectStore, useProjectStoreApi } from "./project-store-provider";

/** How long the "Exported …" toast stays (M50). */
const TOAST_MS = 10_000;

/**
 * [Export] (M47–M52): turns into a progress bar while the server builds the JPG, then is back to
 * [Export]; while another export runs on the server, the bar says "Waiting for another export…"
 * (M72). A toast at the bottom right shows "Exported <file>" for ~10 s with [Download], which
 * saves the file through the browser (M50). Unavailable without a layout (M52), or with a size or
 * DPI over the limits: `reason` is then shown as its tooltip (M68, M69). An export refused for too
 * little disk space (M75), or because the project is full (`maxProjectMb`, M76), says so in a toast.
 */
export function ExportButton({ disabled, reason, maxProjectMb }: { disabled: boolean; reason?: string; maxProjectMb: number }) {
  const t = useTranslations("Project");
  const project = useProjectStore((s) => s.project);
  const exporting = useProjectStore((s) => s.exporting);
  const waiting = useProjectStore((s) => s.exportWaiting);
  const failed = useProjectStore((s) => s.exportFailed);
  const exportCollage = useProjectStore((s) => s.exportCollage);
  const store = useProjectStoreApi();

  async function run() {
    const file = await exportCollage();
    if (!file) {
      // Refused for too little disk space (M75) or a full project (M76): said in a toast, where "Exported …" would be.
      const { exportDiskFull, exportProjectFull } = store.getState();
      if (exportDiskFull) toast.error(t("diskFull"), { duration: TOAST_MS });
      if (exportProjectFull) toast.error(t("projectFull", { limit: maxProjectMb }), { duration: TOAST_MS });
      return;
    }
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

  // Waiting for another export on the server (M72): the same bar, its own label, then as usual.
  const label = waiting ? t("exportWaiting") : t("exporting");
  const button = exporting ? (
    <div className="flex h-7 min-w-32 flex-col justify-center gap-1 text-xs">
      <span aria-hidden className="whitespace-nowrap">{label}</span>
      <div role="progressbar" aria-label={label} className="relative h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div className="absolute inset-y-0 w-1/3 animate-[export-progress_1.2s_ease-in-out_infinite] rounded-full bg-primary motion-reduce:w-full motion-reduce:animate-none" />
      </div>
    </div>
  ) : (
    // A disabled button gets no hover in every browser: the tooltip sits on a wrapper.
    <span title={reason} className="inline-flex">
      <Button size="sm" disabled={disabled} aria-description={reason} onClick={() => void run()}>
        <ImageDownIcon aria-hidden />
        {t("export")}
      </Button>
    </span>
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
