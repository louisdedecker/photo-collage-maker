"use client";

import { useTranslations } from "next-intl";
import { useProjectStore } from "./project-store-provider";

/**
 * Status bar: "Saved" after a change is stored (spec M46) and the last export's file name (M51):
 * `lastExport` from the server (latest file in `exports/`), or the export just made on this screen.
 * `end` goes at the right, after them: the shared footer info (app version, M67).
 */
export function StatusBar({ lastExport, end }: { lastExport: string | null; end?: React.ReactNode }) {
  const t = useTranslations("Project");
  const save = useProjectStore((s) => s.save);
  const exported = useProjectStore((s) => s.exported);
  const last = exported ?? lastExport;

  return (
    <footer className="flex min-h-[25px] gap-3 border-t bg-panel px-3 py-1 text-xs text-muted-foreground">
      {/* Only the changing part is a live region: not the version or (Task 34) the language dropdown. */}
      <div role="status" className="flex min-w-0 gap-3">
        <span>{save === "saving" ? t("saving") : save === "saved" ? t("saved") : null}</span>
        {last ? (
          <span data-testid="last-export" className="truncate">
            {t("lastExport", { file: last })}
          </span>
        ) : null}
      </div>
      <span className="ml-auto shrink-0">{end}</span>
    </footer>
  );
}
