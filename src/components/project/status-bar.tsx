"use client";

import { useTranslations } from "next-intl";
import { useProjectStore } from "./project-store-provider";

/**
 * Status bar: "Saved" after a change is stored (spec M46) and the last export's file name (M51):
 * `lastExport` from the server (latest file in `exports/`), or the export just made on this screen.
 */
export function StatusBar({ lastExport }: { lastExport: string | null }) {
  const t = useTranslations("Project");
  const save = useProjectStore((s) => s.save);
  const exported = useProjectStore((s) => s.exported);
  const last = exported ?? lastExport;

  return (
    <footer role="status" className="flex min-h-[25px] gap-3 border-t bg-[#fafafa] px-3 py-1 text-xs text-muted-foreground">
      <span>{save === "saving" ? t("saving") : save === "saved" ? t("saved") : null}</span>
      {last ? (
        <span data-testid="last-export" className="ml-auto truncate">
          {t("lastExport", { file: last })}
        </span>
      ) : null}
    </footer>
  );
}
