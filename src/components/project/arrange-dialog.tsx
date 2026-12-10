"use client";

import { useTranslations } from "next-intl";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useProjectStore } from "./project-store-provider";

type ArrangeDialogProps = {
  /** Stored names of every photo in the project. */
  photos: readonly string[];
  hasLayout: boolean;
};

/**
 * "Arrange 40 photos automatically?" [Arrange] [Later] (M29, M30), after an import into a project
 * without a layout. Opens once the page shows the new photos (so the count is right) and no
 * duplicate question is open.
 */
export function ArrangeDialog({ photos, hasLayout }: ArrangeDialogProps) {
  const t = useTranslations("Project");
  const offer = useProjectStore((s) => s.arrangeOffer);
  const busy = useProjectStore((s) => s.importing !== null || s.duplicates.length > 0);
  const dismiss = useProjectStore((s) => s.dismissArrangeOffer);
  const rearrange = useProjectStore((s) => s.rearrange);

  const shown = new Set(photos);
  const open = offer !== null && !hasLayout && !busy && offer.every((name) => shown.has(name));

  return (
    // Closing it (Escape) counts as Later: the canvas stays empty.
    <AlertDialog open={open} onOpenChange={(next) => !next && dismiss()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("arrangeTitle", { count: photos.length })}</AlertDialogTitle>
          <AlertDialogDescription>{t("arrangeDescription")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button variant="outline" onClick={dismiss}>
            {t("later")}
          </Button>
          <AlertDialogAction onClick={() => void rearrange()}>{t("arrange")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
