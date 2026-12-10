"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChevronRightIcon } from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { SettingsForm, type SaveResult, type SettingsChoices } from "@/components/settings/settings-form";
import type { Preset, Settings } from "@/lib/storage";
import { DropZone } from "./drop-zone";
import { ImportStatus } from "./import-status";
import { useProjectStore } from "./project-store-provider";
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
  /** Placed photos below the project DPI at export, with their DPI (M44). */
  lowResolution: Readonly<Record<string, number>>;
  maxPhotos: number;
};

export function LeftPane({ settings, choices, presets, photos, placed, lowResolution, maxPhotos }: LeftPaneProps) {
  const t = useTranslations();
  const router = useRouter();
  const open = useProjectStore((s) => s.settingsOpen);
  const setOpen = useProjectStore((s) => s.setSettingsOpen);
  const saveSettings = useProjectStore((s) => s.saveSettings);

  /** Each change saved at once (M13); a renamed project moves to its new address. */
  async function save(next: Settings): Promise<SaveResult> {
    const result = await saveSettings(next);
    if (result.status === "saved") {
      if (result.name !== settings.name) router.replace(`/projects/${encodeURIComponent(result.name)}`);
      return { ok: true, name: result.name };
    }
    return result.status === "bad-name" ? { ok: false, rule: result.rule } : { ok: false };
  }

  return (
    <aside className="flex w-[280px] shrink-0 flex-col gap-3 overflow-y-auto border-r bg-[#fafafa] p-3">
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger className="group flex w-full items-center gap-1 rounded-md py-1 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <ChevronRightIcon
            aria-hidden
            className="size-4 transition-transform motion-reduce:transition-none group-data-[panel-open]:rotate-90"
          />
          {t("Settings.title")}
        </CollapsibleTrigger>
        <CollapsibleContent className="pt-2">
          <SettingsForm mode="edit" defaultValues={settings} choices={choices} presets={presets} onSave={save} />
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

      <ThumbnailGrid photos={photos} placed={placed} lowResolution={lowResolution} />
    </aside>
  );
}
