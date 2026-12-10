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
import type { Preset, Settings } from "@/lib/storage";
import { createProject } from "@/app/actions/projects";

type NewProjectButtonProps = {
  defaultValues: Settings;
  choices: SettingsChoices;
  /** The shared presets; while they load (undefined) the button is disabled. */
  presets?: readonly Preset[];
};

/** [+ New project]: the settings form as a dialog; [Create] makes the project and opens it (M2, M3). */
export function NewProjectButton({ defaultValues, choices, presets }: NewProjectButtonProps) {
  const t = useTranslations();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  async function create(settings: Settings) {
    const result = await createProject(settings);
    if (result.ok) {
      // The home page stays mounted (hidden) after the navigation: close the dialog so it's
      // closed when the user comes back with [Projects].
      setOpen(false);
      router.push(`/projects/${encodeURIComponent(result.name)}`);
    }
    return result;
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button disabled={!presets} />}>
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
          presets={presets ?? []}
          onCancel={() => setOpen(false)}
          onCreate={create}
        />
      </DialogContent>
    </Dialog>
  );
}
