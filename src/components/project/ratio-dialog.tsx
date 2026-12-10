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
 * A settings change that needs a new layout while there is one: the canvas ratio (M14) or the
 * layout system (M58, "Rearrange with Slicing now?"). [Rearrange] keeps the change and rebuilds
 * the whole layout (undoable only for the layout system, M45); [Cancel] (or Escape) puts the old
 * value back.
 */
export function RatioDialog() {
  const t = useTranslations();
  const question = useProjectStore((s) => s.settingsQuestion);
  const answer = useProjectStore((s) => s.answerSettingsQuestion);
  const open = question !== null;
  const system = question?.kind === "system" ? t(`Settings.system.${question.system}`) : null;

  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && answer("cancel")}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{system ? t("Project.systemTitle", { system }) : t("Project.ratioTitle")}</AlertDialogTitle>
          <AlertDialogDescription>
            {system ? t("Project.systemDescription", { system }) : t("Project.ratioDescription")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button variant="outline" onClick={() => answer("cancel")}>
            {t("Project.cancel")}
          </Button>
          <AlertDialogAction onClick={() => answer("rearrange")}>{t("Project.rearrange")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
