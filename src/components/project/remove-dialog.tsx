"use client";

import { useTranslations } from "next-intl";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useProjectStore } from "./project-store-provider";

/**
 * × on a thumbnail → "Delete IMG_1.jpg?" (M28): confirmed, the photo leaves the library, its
 * original and thumbnail are deleted, and if it was in the collage, the collage closes the gap
 * with a local rebuild. Not undoable.
 */
export function RemoveDialog() {
  const t = useTranslations("Project");
  const photo = useProjectStore((s) => s.toRemove);
  const cancel = useProjectStore((s) => s.cancelRemove);
  const confirm = useProjectStore((s) => s.confirmRemove);

  return (
    <AlertDialog open={photo !== null} onOpenChange={(next) => !next && cancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("removeTitle", { name: photo ?? "" })}</AlertDialogTitle>
          <AlertDialogDescription>{t("removeDescription")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => void confirm()}>
            {t("removeConfirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
