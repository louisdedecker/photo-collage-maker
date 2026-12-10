"use client";

import { useState } from "react";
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
  /** Stored names of every photo in the library. */
  photos: readonly string[];
  /** Stored names of the photos in the collage. */
  placed: readonly string[];
};

/**
 * After an import, the new photos not in the collage: with an empty collage "Arrange 40 photos
 * automatically?" [Arrange] [Later] (M29), which builds a layout with the photos of this import
 * only; otherwise "Add 3 photos to the collage?" [Add] [Later] (M38), which places them with a
 * local rebuild. [Later] leaves them in the library (M30). Opens once the page shows the new photos
 * (so the count is right) and no duplicate question is open.
 */
export function ArrangeDialog({ photos, placed }: ArrangeDialogProps) {
  const t = useTranslations("Project");
  const offer = useProjectStore((s) => s.arrangeOffer);
  const busy = useProjectStore((s) => s.importing !== null || s.duplicates.length > 0);
  const dismiss = useProjectStore((s) => s.dismissArrangeOffer);
  const accept = useProjectStore((s) => s.acceptArrangeOffer);

  const shown = new Set(photos);
  const inCollage = new Set(placed);
  // Overwritten photos already in the collage keep their place: nothing to ask about them.
  const count = offer?.filter((name) => !inCollage.has(name)).length ?? 0;
  const open = offer !== null && count > 0 && !busy && offer.every((name) => shown.has(name));
  // The text as last shown, so it doesn't change while the dialog closes.
  const [text, setText] = useState({ count, empty: placed.length === 0 });
  if (open && (text.count !== count || text.empty !== (placed.length === 0))) setText({ count, empty: placed.length === 0 });
  const { empty } = text;

  return (
    // Closing it (Escape) counts as Later: the photos stay in the library.
    <AlertDialog open={open} onOpenChange={(next) => !next && dismiss()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t(empty ? "arrangeTitle" : "addTitle", { count: text.count })}</AlertDialogTitle>
          <AlertDialogDescription>{t(empty ? "arrangeDescription" : "addDescription")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button variant="outline" onClick={dismiss}>
            {t("later")}
          </Button>
          <AlertDialogAction onClick={() => void accept()}>{t(empty ? "arrange" : "add")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
