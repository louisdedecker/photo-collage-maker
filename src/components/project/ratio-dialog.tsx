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

/**
 * A settings change alters the canvas ratio while there is a layout (M14): [Rearrange] keeps the
 * change and rebuilds the whole layout (not undoable); [Cancel] (or Escape) puts the old value back.
 */
export function RatioDialog() {
  const t = useTranslations("Project");
  const open = useProjectStore((s) => s.ratioQuestion);
  const answer = useProjectStore((s) => s.answerRatio);

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && answer("cancel")}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("ratioTitle")}</AlertDialogTitle>
          <AlertDialogDescription>{t("ratioDescription")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button variant="outline" onClick={() => answer("cancel")}>
            {t("cancel")}
          </Button>
          <AlertDialogAction onClick={() => answer("rearrange")}>{t("rearrange")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
