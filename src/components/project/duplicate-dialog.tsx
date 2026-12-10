"use client";

import { useRouter } from "next/navigation";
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
import type { DuplicateChoice } from "./project-store";
import { useProjectStore } from "./project-store-provider";

/** One question per duplicate file: "[name] already exists." [Overwrite] [Ignore] (spec M23). */
export function DuplicateDialog() {
  const t = useTranslations("Project");
  const router = useRouter();
  const duplicate = useProjectStore((s) => s.duplicates[0]);
  const answer = useProjectStore((s) => s.answerDuplicate);

  async function choose(choice: DuplicateChoice) {
    const result = await answer(choice);
    if (result?.ok && result.imported.length > 0) router.refresh();
  }

  return (
    // Closing it (Escape) counts as Ignore: the existing photo stays.
    <AlertDialog open={duplicate !== undefined} onOpenChange={(open) => !open && void choose("ignore")}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("duplicateTitle", { name: duplicate?.name ?? "" })}</AlertDialogTitle>
          <AlertDialogDescription>{t("duplicateDescription")}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button variant="outline" onClick={() => void choose("ignore")}>
            {t("ignore")}
          </Button>
          <AlertDialogAction onClick={() => void choose("overwrite")}>{t("overwrite")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
