"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { SettingsForm } from "@/components/settings/settings-form";

/** [+ New project]: opens the settings form as a dialog (spec M2). */
export function NewProjectButton({ fallbackName }: { fallbackName: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <PlusIcon aria-hidden />
        {t("Home.newProject")}
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("Settings.newProjectTitle")}</DialogTitle>
          <DialogDescription>{t("Settings.newProjectDescription")}</DialogDescription>
        </DialogHeader>
        <SettingsForm
          mode="new"
          onCancel={() => setOpen(false)}
          onCreate={(name) => {
            // Placeholder: no project is created yet (Task 9).
            router.push(`/projects/${encodeURIComponent(name || fallbackName)}`);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
