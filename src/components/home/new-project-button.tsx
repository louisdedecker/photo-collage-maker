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
import { SettingsForm, type SettingsChoices } from "@/components/settings/settings-form";
import type { Settings } from "@/lib/storage";
import { createProject } from "@/app/actions/projects";

type NewProjectButtonProps = { defaultValues: Settings; choices: SettingsChoices };

/** [+ New project]: the settings form as a dialog; [Create] makes the project and opens it (M2, M3). */
export function NewProjectButton({ defaultValues, choices }: NewProjectButtonProps) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  async function create(settings: Settings) {
    const result = await createProject(settings);
    if (result.ok) router.push(`/projects/${encodeURIComponent(result.name)}`);
    return result;
  }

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
          defaultValues={defaultValues}
          choices={choices}
          onCancel={() => setOpen(false)}
          onCreate={create}
        />
      </DialogContent>
    </Dialog>
  );
}
