"use client";

import { useId, useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { Trash2Icon } from "lucide-react";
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
import { useNameRuleMessage } from "@/components/use-name-rule-message";
import type { LayoutSystemId, PhotoOrder } from "@/lib/layout";
import { convertSize, exportPixels, UNITS, type Unit } from "@/lib/size";
import type { NameResult, Preset, Settings } from "@/lib/storage";
import type { NameRule } from "@/lib/storage/names";
import { SavePreset } from "./save-preset";
import { usePresets } from "./use-presets";

/** The layout systems and orders to offer: see `SETTINGS_CHOICES` in `./choices`. */
export type SettingsChoices = {
  layoutSystems: readonly LayoutSystemId[];
  orders: readonly PhotoOrder[];
};

type SettingsFormProps = {
  /** "new": shows [Cancel] [Create]. "edit": the project's Settings section (no buttons, wired in Task 22). */
  mode: "new" | "edit";
  defaultValues: Settings;
  choices: SettingsChoices;
  /** The shared presets from `presets.json` (M9). */
  presets: readonly Preset[];
  onCancel?: () => void;
  /** [Create]: creates the project; a broken name rule is shown under the name (M3). */
  onCreate?: (settings: Settings) => Promise<NameResult>;
};

/** A positive number from a field, or null. */
function positive(value: string): number | null {
  const n = Number(value);
  return value.trim() !== "" && Number.isFinite(n) && n > 0 ? n : null;
}

/** Settings form (spec §4 Settings form): name, presets, size, unit, DPI, layout system, order (M2, M7 to M12, M58, M59). */
export function SettingsForm({ mode, defaultValues, choices, presets: savedPresets, onCancel, onCreate }: SettingsFormProps) {
  const t = useTranslations("Settings");
  const format = useFormatter();
  const ruleMessage = useNameRuleMessage();
  const id = useId();

  const [width, setWidth] = useState(String(defaultValues.width));
  const [height, setHeight] = useState(String(defaultValues.height));
  const [unit, setUnit] = useState<Unit>(defaultValues.unit);
  const [dpi, setDpi] = useState(String(defaultValues.dpi));
  const [layoutSystem, setLayoutSystem] = useState(defaultValues.layoutSystem);
  const [order, setOrder] = useState(defaultValues.order);
  const [nameError, setNameError] = useState<NameRule | null>(null);
  const [pending, startTransition] = useTransition();
  const [deleting, startDeleting] = useTransition();

  const units = UNITS.map((value) => ({ value, label: t(`units.${value}`) }));
  const layoutSystems = choices.layoutSystems.map((value) => ({ value, label: t(`system.${value}`) }));
  const orders = choices.orders.map((value) => ({ value, label: t(`orderOption.${value}`) }));

  const size = { width: positive(width), height: positive(height), dpi: positive(dpi) };
  const pixels =
    unit === "cm" && size.width && size.height && size.dpi
      ? exportPixels({ width: size.width, height: size.height, unit, dpi: size.dpi })
      : null;
  const values = size.width && size.height && size.dpi ? { width: size.width, height: size.height, unit, dpi: size.dpi } : null;

  const presets = usePresets(savedPresets, values);
  const presetItems = presets.presets.map((p) => ({ value: p.name, label: p.name }));

  /** Picking a preset fills size, unit and DPI (M12). */
  function pickPreset(name: string) {
    const preset = presets.pick(name);
    if (!preset) return;
    setWidth(String(preset.width));
    setHeight(String(preset.height));
    setUnit(preset.unit);
    setDpi(String(preset.dpi));
  }

  /** Switching the unit converts the size, so the export size stays the same (M7). */
  function changeUnit(next: Unit) {
    if (size.width && size.height && size.dpi) {
      const converted = convertSize({ width: size.width, height: size.height }, unit, next, size.dpi);
      setWidth(String(converted.width));
      setHeight(String(converted.height));
    }
    setUnit(next);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onCreate || !size.width || !size.height || !size.dpi) return;
    const settings: Settings = {
      name: String(new FormData(event.currentTarget).get("name") ?? ""),
      width: size.width,
      height: size.height,
      unit,
      dpi: size.dpi,
      layoutSystem,
      order,
    };
    startTransition(async () => {
      const result = await onCreate(settings);
      if (!result.ok) setNameError(result.rule);
    });
  }

  const nameErrorId = `${id}-name-error`;
  const pixelsId = `${id}-pixels`;
  const sizeStep = unit === "px" ? 1 : "any";

  return (
    <form onSubmit={handleSubmit} className="grid gap-3 text-sm">
      <div className="grid grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-2">
        <Label htmlFor={`${id}-name`}>{t("name")}</Label>
        <Input
          id={`${id}-name`}
          name="name"
          defaultValue={defaultValues.name}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={nameError !== null}
          aria-describedby={nameError ? nameErrorId : undefined}
          onChange={() => setNameError(null)}
        />
        {mode === "new" ? (
          <p id={nameErrorId} role="alert" className="col-start-2 -mt-1 min-h-5 text-sm text-destructive">
            {nameError === null ? null : ruleMessage(nameError)}
          </p>
        ) : null}

        <Label id={`${id}-preset`}>{t("preset")}</Label>
        <div className="flex min-w-0 items-center gap-1.5">
          <Select
            items={presetItems}
            value={presets.current?.name ?? null}
            onValueChange={(next) => next && pickPreset(next)}
          >
            <SelectTrigger aria-labelledby={`${id}-preset`} className="min-w-0 flex-1">
              <SelectValue placeholder={t(presetItems.length ? "presetPlaceholder" : "noPresets")} />
            </SelectTrigger>
            <SelectContent>
              {presetItems.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={!presets.current || deleting}
            aria-label={presets.current ? t("deletePreset", { name: presets.current.name }) : t("deletePresetNone")}
            title={presets.current ? t("deletePreset", { name: presets.current.name }) : t("deletePresetNone")}
            onClick={() => {
              const name = presets.current?.name;
              if (name) startDeleting(() => presets.remove(name));
            }}
          >
            <Trash2Icon aria-hidden />
          </Button>
        </div>

        <span className="text-sm font-medium">{t("size")}</span>
        <div className="flex items-center gap-1.5">
          <Input
            aria-label={t("width")}
            aria-describedby={pixels ? pixelsId : undefined}
            name="width"
            type="number"
            required
            min={0}
            step={sizeStep}
            autoComplete="off"
            inputMode="decimal"
            value={width}
            onChange={(e) => setWidth(e.target.value)}
            className="min-w-0 flex-1 font-mono"
          />
          <span aria-hidden className="text-muted-foreground">
            {t("times")}
          </span>
          <Input
            aria-label={t("height")}
            aria-describedby={pixels ? pixelsId : undefined}
            name="height"
            type="number"
            required
            min={0}
            step={sizeStep}
            autoComplete="off"
            inputMode="decimal"
            value={height}
            onChange={(e) => setHeight(e.target.value)}
            className="min-w-0 flex-1 font-mono"
          />
          <Select items={units} value={unit} onValueChange={(next) => next && changeUnit(next)}>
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
        {pixels ? (
          <p id={pixelsId} className="col-start-2 -mt-1 font-mono text-xs text-muted-foreground tabular-nums">
            {t("exportPixels", {
              width: format.number(pixels.width),
              height: format.number(pixels.height),
            })}
          </p>
        ) : null}

        <Label htmlFor={`${id}-dpi`}>{t("dpi")}</Label>
        <Input
          id={`${id}-dpi`}
          name="dpi"
          type="number"
          required
          min={1}
          step={1}
          autoComplete="off"
          inputMode="numeric"
          value={dpi}
          onChange={(e) => setDpi(e.target.value)}
          className="w-20 font-mono"
        />

        <Label id={`${id}-layout`}>{t("layout")}</Label>
        <Select items={layoutSystems} value={layoutSystem} onValueChange={(next) => next && setLayoutSystem(next)}>
          <SelectTrigger aria-labelledby={`${id}-layout`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {layoutSystems.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Label id={`${id}-order`}>{t("order")}</Label>
        <Select items={orders} value={order} onValueChange={(next) => next && setOrder(next)}>
          <SelectTrigger aria-labelledby={`${id}-order`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {orders.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <SavePreset values={values} onSave={presets.save} />

      {mode === "new" ? (
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            {t("cancel")}
          </Button>
          <Button type="submit" disabled={pending}>
            {t("create")}
          </Button>
        </div>
      ) : null}
    </form>
  );
}
