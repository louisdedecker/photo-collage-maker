"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type SettingsFormProps = {
  /** "new": shows [Cancel] [Create]. "edit": the project's Settings section (no buttons). */
  mode: "new" | "edit";
  defaultName?: string;
  onCancel?: () => void;
  onCreate?: (name: string) => void;
};

/**
 * Settings form (spec §4 Settings form). Placeholder only: no logic yet (Tasks 9, 10, 22).
 */
export function SettingsForm({ mode, defaultName = "", onCancel, onCreate }: SettingsFormProps) {
  const t = useTranslations("Settings");
  const tp = useTranslations("Placeholder.presets");
  const id = useId();

  const presets = [
    { value: "landscape", label: tp("landscape") },
    { value: "portrait", label: tp("portrait") },
  ];
  const units = [
    { value: "cm", label: t("units.cm") },
    { value: "px", label: t("units.px") },
  ];

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name") ?? "").trim();
    onCreate?.(name);
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-3 text-sm">
      <div className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-2">
        <Label htmlFor={`${id}-name`}>{t("name")}</Label>
        <Input id={`${id}-name`} name="name" defaultValue={defaultName} autoComplete="off" />

        <Label id={`${id}-preset`}>{t("preset")}</Label>
        <Select items={presets} defaultValue="landscape">
          <SelectTrigger aria-labelledby={`${id}-preset`} className="w-full">
            <SelectValue placeholder={t("presetPlaceholder")} />
          </SelectTrigger>
          <SelectContent>
            {presets.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <span className="text-sm font-medium">{t("size")}</span>
        <div className="flex items-center gap-1.5">
          <Input
            aria-label={t("width")}
            name="width"
            type="number"
            autoComplete="off"
            inputMode="decimal"
            defaultValue={64}
            className="min-w-0 flex-1 font-mono"
          />
          <span aria-hidden className="text-muted-foreground">
            {t("times")}
          </span>
          <Input
            aria-label={t("height")}
            name="height"
            type="number"
            autoComplete="off"
            inputMode="decimal"
            defaultValue={48}
            className="min-w-0 flex-1 font-mono"
          />
          <Select items={units} defaultValue="cm">
            <SelectTrigger aria-label={t("unit")} className="w-16 shrink-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {units.map((u) => (
                <SelectItem key={u.value} value={u.value}>
                  {u.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <Label htmlFor={`${id}-dpi`}>{t("dpi")}</Label>
        <Input
          id={`${id}-dpi`}
          name="dpi"
          type="number"
          autoComplete="off"
          inputMode="numeric"
          defaultValue={300}
          className="w-20 font-mono"
        />
      </div>

      <div>
        <Button type="button" variant="outline" size="sm">
          {t("saveAsPreset")}
        </Button>
      </div>

      {mode === "new" ? (
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            {t("cancel")}
          </Button>
          <Button type="submit">{t("create")}</Button>
        </div>
      ) : null}
    </form>
  );
}
