"use client";

import { useTranslations } from "next-intl";
import { useProjectStore } from "./project-store-provider";

/** Import progress "Importing 12 / 40…" (M22), with the HEIC warning in the hosted mode, after "Waiting for another import…" (M77), the messages of the last import (M18, M18b, M24, M70, M71, M75, M76), a failed removal (M28), swap (M36), crop (M41) or settings change (M13). */
export function ImportStatus({ hosted = false }: { hosted?: boolean }) {
  const t = useTranslations("Project");
  const importing = useProjectStore((s) => s.importing);
  const importHeic = useProjectStore((s) => s.importHeic);
  const last = useProjectStore((s) => s.lastImport);
  const failed = useProjectStore((s) => s.importFailed);
  const dropTooBig = useProjectStore((s) => s.dropTooBig);
  const removeFailed = useProjectStore((s) => s.removeFailed);
  const swapFailed = useProjectStore((s) => s.swapFailed);
  const cropFailed = useProjectStore((s) => s.cropFailed);
  const settingsFailed = useProjectStore((s) => s.settingsFailed);

  if (importing) {
    const { done, total, waiting } = importing;
    const percent = total ? Math.round((done / total) * 100) : 0;
    const label = waiting ? t("importWaiting") : total === null ? t("importingStart") : t("importing", { done, total });
    return (
      <div className="flex flex-col gap-1.5 text-xs">
        <span aria-live="polite" className="tabular-nums">
          {label}
        </span>
        <div
          role="progressbar"
          aria-label={t("importProgress")}
          aria-valuemin={0}
          aria-valuemax={total ?? undefined}
          aria-valuenow={total === null ? undefined : done}
          className="h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full bg-primary transition-[width] motion-reduce:transition-none"
            style={{ width: `${percent}%` }}
          />
        </div>
        {/* Hosted mode: HEIC photos are converted on a shared server, which can take a while. */}
        {hosted && importHeic ? <p className="text-warning-foreground">⚠ {t("heicSlow")}</p> : null}
      </div>
    );
  }

  const messages: string[] = [];
  if (failed) messages.push(t("importFailed"));
  if (dropTooBig) messages.push(t("dropTooBig"));
  if (removeFailed) messages.push(t("removeFailed"));
  if (swapFailed) messages.push(t("swapFailed"));
  if (cropFailed) messages.push(t("cropFailed"));
  if (settingsFailed) messages.push(t("settingsFailed"));
  if (last && !last.ok && last.reason === "limit") messages.push(t("limit", { fit: last.fit, limit: last.limit, photos: last.photos }));
  if (last && !last.ok && last.reason === "disk-full") messages.push(t("diskFull"));
  if (last && !last.ok && last.reason === "project-full") {
    // Nothing left at all: the same words as a refused export (M76).
    messages.push(
      last.leftMb > 0
        ? t("projectSpaceLeft", { left: last.leftMb, limit: last.limitMb, drop: last.dropMb })
        : t("projectFull", { limit: last.limitMb }),
    );
  }
  if (last && last.skipped > 0) messages.push(t("skipped", { count: last.skipped }));
  if (last?.tooBig) messages.push(t("tooBig", { count: last.tooBig.files, limit: last.tooBig.limitMb }));
  if (last?.tooManyPixels) {
    messages.push(t("tooManyPixels", { count: last.tooManyPixels.files, limit: last.tooManyPixels.limitMp }));
  }
  if (messages.length === 0) return null;

  return (
    <div aria-live="polite" className="flex flex-col gap-1 rounded-md border bg-background px-2.5 py-2 text-xs">
      {messages.map((message) => (
        <p key={message}>{message}</p>
      ))}
    </div>
  );
}
