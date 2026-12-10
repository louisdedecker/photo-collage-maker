"use client";

import { useTranslations } from "next-intl";
import { ChevronRightIcon } from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { SettingsForm, type SettingsChoices } from "@/components/settings/settings-form";
import type { Preset, Settings } from "@/lib/storage";
import { DropZone } from "./drop-zone";
import { ImportStatus } from "./import-status";
import { ThumbnailGrid } from "./thumbnail-grid";

/** Left pane: Settings, photo counter, drop zone, thumbnail grid (spec §4 Project screen). */
type LeftPaneProps = {
  settings: Settings;
  choices: SettingsChoices;
  presets: readonly Preset[];
  /** Stored names of the imported photos, in import order. */
  photos: readonly string[];
  /** Stored names of the photos in the collage (M60). */
  placed: readonly string[];
  maxPhotos: number;
};

export function LeftPane({ settings, choices, presets, photos, placed, maxPhotos }: LeftPaneProps) {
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
        <span className="font-mono text-xs text-muted-foreground tabular-nums">
          {t("Project.counter", { count: photos.length, max: maxPhotos })}
        </span>
      </div>

      <DropZone />
      <ImportStatus />

      <ThumbnailGrid photos={photos} placed={placed} />
    </aside>
  );
}
