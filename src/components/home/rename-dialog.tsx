"use client";

import { useId, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FORBIDDEN_NAME_CHARS, type NameRule } from "@/lib/storage/names";
import { renameProject } from "@/app/actions/projects";

type RenameDialogProps = {
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** "⋯" → Rename: asks for a new name; name rule errors are shown under the field (M3, M4). */
export function RenameDialog({ name, open, onOpenChange }: RenameDialogProps) {
  const t = useTranslations("Home");
  const tRules = useTranslations("NameRules");
  const id = useId();
  const [error, setError] = useState<NameRule | null>(null);
  const [pending, startTransition] = useTransition();

  function handleOpenChange(next: boolean) {
    if (!next) setError(null);
    onOpenChange(next);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const to = String(new FormData(event.currentTarget).get("name") ?? "");
    startTransition(async () => {
      const result = await renameProject(name, to);
      if (result.ok) handleOpenChange(false);
      else setError(result.rule);
    });
  }

  const errorId = `${id}-error`;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("renameTitle")}</DialogTitle>
          <DialogDescription>{t("renameDescription")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-name`}>{t("newName")}</Label>
            <Input
              id={`${id}-name`}
              name="name"
              defaultValue={name}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={error !== null}
              aria-describedby={error ? errorId : undefined}
              onChange={() => setError(null)}
            />
            <p id={errorId} role="alert" className="min-h-5 text-sm text-destructive">
              {error === null
                ? null
                : error === "forbidden"
                  ? tRules("forbidden", { chars: FORBIDDEN_NAME_CHARS.join(" ") })
                  : tRules(error)}
            </p>
          </div>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" />}>{t("cancel")}</DialogClose>
            <Button type="submit" disabled={pending}>
              {t("renameSubmit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
