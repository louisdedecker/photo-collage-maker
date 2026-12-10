"use client";

import { useTranslations } from "next-intl";
import { ChevronRightIcon, ImagePlusIcon } from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { SettingsForm, type SettingsChoices } from "@/components/settings/settings-form";
import type { Preset, Settings } from "@/lib/storage";

/** Left pane: Settings, photo counter, drop zone, thumbnail grid (spec §4 Project screen). */
type LeftPaneProps = { settings: Settings; choices: SettingsChoices; presets: readonly Preset[]; maxPhotos: number };

export function LeftPane({ settings, choices, presets, maxPhotos }: LeftPaneProps) {
  const t = useTranslations();

  return (
    <aside className="flex w-[280px] shrink-0 flex-col gap-3 overflow-y-auto border-r bg-[#fafafa] p-3">
      <Collapsible>
        <CollapsibleTrigger className="group flex w-full items-center gap-1 rounded-md py-1 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <ChevronRightIcon
            aria-hidden
            className="size-4 transition-transform motion-reduce:transition-none group-data-[panel-open]:rotate-90"
          />
          {t("Settings.title")}
        </CollapsibleTrigger>
        <CollapsibleContent className="pt-2">
          <SettingsForm mode="edit" defaultValues={settings} choices={choices} presets={presets} />
        </CollapsibleContent>
      </Collapsible>

      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">{t("Project.photos")}</span>
        <span className="font-mono text-xs text-muted-foreground">
          {t("Project.counter", { count: 0, max: maxPhotos })}
        </span>
      </div>

      <div className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-input bg-background px-3 py-6 text-center text-xs text-muted-foreground">
        <ImagePlusIcon aria-hidden className="size-5" />
        {t("Project.dropZone")}
      </div>

      <ul aria-label={t("Project.thumbnailsLabel")} className="grid grid-cols-3 gap-1.5" />
    </aside>
  );
}
