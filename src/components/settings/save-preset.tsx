"use client";

import { useId, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { isNameTooLong, MAX_NAME_LENGTH } from "@/lib/storage/names";
import type { PresetRule, PresetSize } from "@/lib/storage/presets";

type SavePresetProps = {
  /** The form's size, unit and DPI; null while a field isn't a valid number. */
  values: PresetSize | null;
  /** Saves the values under the name; resolves to the broken name rule, or null once saved. */
  onSave: (name: string, values: PresetSize) => Promise<PresetRule | null>;
  /** Saved, [Cancel] or Escape: the row goes away. */
  onClose: () => void;
  className?: string;
};

/**
 * The "Preset name" row under the preset picker (M10, M11b), opened by [+] or "Save current size
 * as preset…": asks a name, then saves the form's size, unit and DPI.
 * Not a nested `<form>`: Enter in the name field saves instead of submitting the settings form.
 */
export function SavePreset({ values, onSave, onClose, className }: SavePresetProps) {
  const t = useTranslations("Settings");
  const tr = useTranslations("PresetRules");
  const id = useId();
  const [error, setError] = useState<PresetRule | null>(null);
  const [pending, startTransition] = useTransition();
  const field = useRef<HTMLInputElement>(null);

  function save() {
    const name = field.current?.value ?? "";
    if (!values) return;
    if (isNameTooLong(name)) return setError("too-long");
    startTransition(async () => {
      const rule = await onSave(name, values);
      setError(rule);
      if (rule === null) onClose();
    });
  }

  const errorId = `${id}-error`;
  return (
    <div className={cn("grid gap-1", className)}>
      <div className="flex items-center gap-1.5">
        <Input
          ref={field}
          aria-label={t("presetName")}
          aria-invalid={error !== null}
          aria-describedby={error ? errorId : undefined}
          placeholder={t("presetNamePlaceholder")}
          autoComplete="off"
          spellCheck={false}
          autoFocus
          className="min-w-0 flex-1"
          onChange={() => setError(null)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              save();
            } else if (e.key === "Escape") {
              e.preventDefault();
              onClose();
            }
          }}
        />
        <Button type="button" size="sm" disabled={pending || !values} onClick={save}>
          {t("savePreset")}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          {t("cancel")}
        </Button>
      </div>
      {error === null ? null : (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error === "too-long" ? tr("too-long", { max: MAX_NAME_LENGTH }) : tr(error)}
        </p>
      )}
    </div>
  );
}
