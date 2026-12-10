"use client";

import { useTranslations } from "next-intl";
import { useProjectStore } from "./project-store-provider";

/** Status bar: "Saved" after a change is stored (spec M46); the last export comes later (M51). */
export function StatusBar() {
  const t = useTranslations("Project");
  const save = useProjectStore((s) => s.save);

  return (
    <footer role="status" className="min-h-[25px] border-t bg-[#fafafa] px-3 py-1 text-xs text-muted-foreground">
      {save === "saving" ? t("saving") : save === "saved" ? t("saved") : null}
    </footer>
  );
}
