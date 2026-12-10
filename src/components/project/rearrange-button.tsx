"use client";

import { useTranslations } from "next-intl";
import { WandSparklesIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useProjectStore } from "./project-store-provider";

/** [Rearrange] (M31): a new layout for the photos in the collage; the page refreshes with it once saved. */
export function RearrangeButton({ disabled }: { disabled: boolean }) {
  const t = useTranslations("Project");
  const rearrange = useProjectStore((s) => s.rearrange);
  const running = useProjectStore((s) => s.rearranging);

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={disabled || running}
      aria-busy={running || undefined}
      onClick={() => void rearrange()}
    >
      <WandSparklesIcon aria-hidden />
      {t("rearrange")}
    </Button>
  );
}
