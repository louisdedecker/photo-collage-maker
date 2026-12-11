"use client";

import { useId, useRef, useState, useTransition } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useNameRuleMessage } from "@/components/use-name-rule-message";
import type { LayoutSystemId, PhotoOrder } from "@/lib/layout";
import { convertSize, DPI_MAX, DPI_MIN, exportPixels, sizeProblem, UNITS, type Unit } from "@/lib/size";
import type { NameResult, Preset, Settings } from "@/lib/storage";
import { isNameTooLong, type NameRule } from "@/lib/storage/names";
import { SavePreset } from "./save-preset";
import { usePresets } from "./use-presets";
import { useSizeProblemMessage } from "./use-size-problem-message";

/** The layout systems and orders to offer, and the export size limit: see `SETTINGS_CHOICES` in `./choices`. */
export type SettingsChoices = {
  layoutSystems: readonly LayoutSystemId[];
  orders: readonly PhotoOrder[];
  /** `MAX_EXPORT_MP` from the server's config (M68). */
  maxExportMp: number;
};

/**
 * How saving a change in "edit" mode ended: saved (under the project's name after it), a broken
 * name rule (shown under the name), or not saved (cancelled or failed: the fields go back).
 */
export type SaveResult = { ok: true; name: string } | { ok: false; rule?: NameRule };

type SettingsFormProps = {
  /** "new": shows [Cancel] [Create]. "edit": the project's Settings section, each change saved at once through `onSave`. */
  mode: "new" | "edit";
  defaultValues: Settings;
  choices: SettingsChoices;
  /** The shared presets from `presets.json` (M9); the built-in ones in the hosted mode (M92). */
  presets: readonly Preset[];
  /**
   * Hosted mode, "edit" only: no Name field (the project keeps its session ID as its name, M93) and a
   * read-only preset picker: no [+], no bin, no "Save current size as preset…", no "Restore default presets" (M92).
   */
  hosted?: boolean;
  onCancel?: () => void;
  /** [Create]: creates the project; a broken name rule is shown under the name (M3). */
  onCreate?: (settings: Settings) => Promise<NameResult>;
  /** "edit" mode: saves the settings with one change (M13). */
  onSave?: (settings: Settings) => Promise<SaveResult>;
};

/** The two items at the end of the preset picker's list (M11b): not presets, actions. */
const SAVE_PRESET = { action: "save" } as const;
const RESTORE_PRESETS = { action: "restore" } as const;
type PresetAction = typeof SAVE_PRESET | typeof RESTORE_PRESETS;

/** A positive number from a field, or null. */
function positive(value: string): number | null {
  const n = Number(value);
  return value.trim() !== "" && Number.isFinite(n) && n > 0 ? n : null;
}

/** Whether saving `next` over `saved` would change nothing. */
function unchanged(saved: Settings, next: Settings): boolean {
  return (
    saved.name === next.name.trim() &&
    saved.width === next.width &&
    saved.height === next.height &&
    saved.unit === next.unit &&
    saved.dpi === next.dpi &&
    saved.layoutSystem === next.layoutSystem &&
    saved.order === next.order
  );
}

/**
 * Settings form (spec §4 Settings form): name, presets, size, unit, DPI, layout system, order (M2,
 * M7 to M12, M11b, M58, M59). In "edit" mode every change is saved at once (M13): a dropdown or preset
 * when picked, a text or number field when it loses focus or on Enter.
 */
export function SettingsForm({ mode, defaultValues, choices, presets: savedPresets, hosted = false, onCancel, onCreate, onSave }: SettingsFormProps) {
  const t = useTranslations("Settings");
  const format = useFormatter();
  const ruleMessage = useNameRuleMessage();
  const problemMessage = useSizeProblemMessage(choices.maxExportMp);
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
  const [restoring, startRestoring] = useTransition();
  // The "Preset name" row under the picker, opened by [+] or "Save current size as preset…" (M11b).
  const [savingPreset, setSavingPreset] = useState(false);
  // "edit" mode: the settings as last saved, and the saves, sent one after another.
  const saved = useRef(defaultValues);
  const saves = useRef<Promise<void>>(Promise.resolve());

  /** Puts the fields back to the saved settings (a cancelled or failed change). */
  function revert() {
    const s = saved.current;
    setWidth(String(s.width));
    setHeight(String(s.height));
    setUnit(s.unit);
    setDpi(String(s.dpi));
    setLayoutSystem(s.layoutSystem);
    setOrder(s.order);
  }

  /** "edit" mode: saves the saved settings with `change` applied, after any save still running. */
  function commit(change: Partial<Settings>) {
    if (mode !== "edit" || !onSave) return;
    if (change.name !== undefined && isNameTooLong(change.name)) return setNameError("too-long");
    saves.current = saves.current.then(async () => {
      const next = { ...saved.current, ...change };
      if (unchanged(saved.current, next)) return;
      const result = await onSave(next);
      if (result.ok) {
        saved.current = { ...next, name: result.name };
        if ("name" in change) setNameError(null);
      } else if (result.rule) {
        setNameError(result.rule);
      } else {
        revert();
      }
    });
  }

  /**
   * "edit" mode: the size pair or DPI field left (or Enter): saved when all three are valid; over the
   * limits, kept with the message and not saved (M68, M69); empty or not a number, put back.
   */
  function commitSize() {
    if (!values) revert();
    else if (!problem) commit({ width: values.width, height: values.height, dpi: values.dpi });
  }

  const units = UNITS.map((value) => ({ value, label: t(`units.${value}`) }));
  const layoutSystems = choices.layoutSystems.map((value) => ({ value, label: t(`system.${value}`) }));
  const orders = choices.orders.map((value) => ({ value, label: t(`orderOption.${value}`) }));

  const size = { width: positive(width), height: positive(height), dpi: positive(dpi) };
  const pixels =
    unit === "cm" && size.width && size.height && size.dpi
      ? exportPixels({ width: size.width, height: size.height, unit, dpi: size.dpi })
      : null;
  const values = size.width && size.height && size.dpi ? { width: size.width, height: size.height, unit, dpi: size.dpi } : null;
  // A size or DPI over the limits shows its message; it can't be saved, created or kept as a preset (M68, M69).
  const problem = values ? sizeProblem(values, choices.maxExportMp) : null;

  const presets = usePresets(savedPresets, values);
  const presetItems = presets.presets.map((p) => ({ value: p.name, label: p.name }));
  const pickerItems: { value: string | PresetAction; label: string }[] = hosted
    ? presetItems
    : [...presetItems, { value: SAVE_PRESET, label: t("savePresetItem") }, { value: RESTORE_PRESETS, label: t("restorePresets") }];

  /** A preset or one of the actions at the end of the list (M11b) picked in the picker. */
  function choosePreset(next: string | PresetAction | null) {
    if (next === SAVE_PRESET) setSavingPreset(true);
    else if (next === RESTORE_PRESETS) startRestoring(() => presets.restore());
    else if (typeof next === "string") pickPreset(next);
  }

  /** Picking a preset fills size, unit and DPI (M12). */
  function pickPreset(name: string) {
    const preset = presets.pick(name);
    if (!preset) return;
    setWidth(String(preset.width));
    setHeight(String(preset.height));
    setUnit(preset.unit);
    setDpi(String(preset.dpi));
    if (!sizeProblem(preset, choices.maxExportMp)) {
      commit({ width: preset.width, height: preset.height, unit: preset.unit, dpi: preset.dpi });
    }
  }

  /** Switching the unit converts the size, so the export size stays the same (M7). */
  function changeUnit(next: Unit) {
    if (size.width && size.height && size.dpi) {
      const converted = convertSize({ width: size.width, height: size.height }, unit, next, size.dpi);
      setWidth(String(converted.width));
      setHeight(String(converted.height));
      if (!problem) commit({ ...converted, unit: next, dpi: size.dpi });
    }
    setUnit(next);
  }

  /** "edit" mode, Enter in the name, size or DPI field: saved, like leaving it; the focus stays. */
  function saveOnEnter(event: React.KeyboardEvent<HTMLFormElement>) {
    const field = event.target;
    if (event.key !== "Enter" || !(field instanceof HTMLInputElement)) return;
    if (!["name", "width", "height", "dpi"].includes(field.name)) return;
    event.preventDefault();
    if (field.name === "name") commit({ name: field.value });
    else commitSize();
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onCreate || !size.width || !size.height || !size.dpi || problem) return;
    const settings: Settings = {
      name: String(new FormData(event.currentTarget).get("name") ?? ""),
      width: size.width,
      height: size.height,
      unit,
      dpi: size.dpi,
      layoutSystem,
      order,
    };
    if (isNameTooLong(settings.name)) return setNameError("too-long");
    startTransition(async () => {
      const result = await onCreate(settings);
      if (!result.ok) setNameError(result.rule);
    });
  }

  const nameErrorId = `${id}-name-error`;
  const pixelsId = `${id}-pixels`;
  const problemId = `${id}-size-problem`;
  const sizeDescribedBy = [pixels ? pixelsId : null, problem && problem.rule !== "dpi" ? problemId : null].filter(Boolean).join(" ") || undefined;
  const sizeStep = unit === "px" ? 1 : "any";

  return (
    <form onSubmit={handleSubmit} onKeyDown={mode === "edit" ? saveOnEnter : undefined} className="grid gap-3 text-sm">
      <div className="grid grid-cols-[minmax(3.5rem,auto)_minmax(0,1fr)] items-center gap-2">
        {hosted ? null : (
          <>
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
              onBlur={(e) => commit({ name: e.target.value })}
            />
            {mode === "new" || nameError !== null ? (
              <p id={nameErrorId} role="alert" className="col-start-2 -mt-1 min-h-5 text-sm text-destructive">
                {nameError === null ? null : ruleMessage(nameError)}
              </p>
            ) : null}
          </>
        )}

        <Label id={`${id}-preset`}>{t("preset")}</Label>
        <div className="flex min-w-0 items-center gap-1.5">
          <Select<string | PresetAction>
            items={pickerItems}
            value={presets.current?.name ?? null}
            onValueChange={choosePreset}
          >
            <SelectTrigger aria-labelledby={`${id}-preset`} className="min-w-0 flex-1">
              <SelectValue placeholder={t(presetItems.length ? "presetPlaceholder" : "noPresets")} />
            </SelectTrigger>
            {/* As wide as its longest item: "Save current size as preset…" is longer than the trigger. */}
            <SelectContent className="w-auto min-w-(--anchor-width)">
              {presetItems.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
              {hosted ? null : (
                <>
                  {presetItems.length ? <SelectSeparator /> : null}
                  <SelectItem value={SAVE_PRESET} disabled={!values || problem !== null}>
                    {t("savePresetItem")}
                  </SelectItem>
                  <SelectItem value={RESTORE_PRESETS} disabled={restoring}>
                    {t("restorePresets")}
                  </SelectItem>
                </>
              )}
            </SelectContent>
          </Select>
          {hosted ? null : (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={!values || problem !== null}
                aria-expanded={savingPreset}
                aria-label={t("addPreset")}
                title={t("addPreset")}
                onClick={() => setSavingPreset((open) => !open)}
              >
                <PlusIcon aria-hidden />
              </Button>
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
            </>
          )}
        </div>
        {savingPreset && !hosted ? (
          <SavePreset
            className="col-start-2 -mt-1"
            values={problem ? null : values}
            onSave={presets.save}
            onClose={() => setSavingPreset(false)}
          />
        ) : null}

        <span className="text-sm font-medium">{t("size")}</span>
        {/* Width and height are saved together when the focus leaves the pair, so 64 × 48 → 32 × 24 is one same-ratio change (M14b). */}
        <div
          className="flex items-center gap-1.5"
          onBlur={(e) => {
            const to = e.relatedTarget;
            if (e.target instanceof HTMLInputElement && !(to instanceof Node && e.currentTarget.contains(to))) commitSize();
          }}
        >
          <Input
            aria-label={t("width")}
            aria-describedby={sizeDescribedBy}
            aria-invalid={problem !== null && problem.rule !== "dpi"}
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
            aria-describedby={sizeDescribedBy}
            aria-invalid={problem !== null && problem.rule !== "dpi"}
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
        {problem && problem.rule !== "dpi" ? (
          <p id={problemId} role="alert" className="col-start-2 -mt-1 text-sm text-destructive">
            {problemMessage(problem)}
          </p>
        ) : null}

        <Label htmlFor={`${id}-dpi`}>{t("dpi")}</Label>
        <Input
          id={`${id}-dpi`}
          name="dpi"
          type="number"
          required
          min={DPI_MIN}
          max={DPI_MAX}
          step={1}
          autoComplete="off"
          inputMode="numeric"
          aria-invalid={problem?.rule === "dpi"}
          aria-describedby={problem?.rule === "dpi" ? `${id}-dpi-problem` : undefined}
          value={dpi}
          onChange={(e) => setDpi(e.target.value)}
          onBlur={commitSize}
          className="w-20 font-mono"
        />
        {problem?.rule === "dpi" ? (
          <p id={`${id}-dpi-problem`} role="alert" className="col-start-2 -mt-1 text-sm text-destructive">
            {problemMessage(problem)}
          </p>
        ) : null}

        <Label id={`${id}-layout`}>{t("layout")}</Label>
        <Select items={layoutSystems} value={layoutSystem} onValueChange={(next) => {
            if (!next) return;
            setLayoutSystem(next);
            commit({ layoutSystem: next });
          }}>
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
        <Select items={orders} value={order} onValueChange={(next) => {
            if (!next) return;
            setOrder(next);
            commit({ order: next });
          }}>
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

      {mode === "new" ? (
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onCancel}>
            {t("cancel")}
          </Button>
          <Button type="submit" disabled={pending || problem !== null}>
            {t("create")}
          </Button>
        </div>
      ) : null}
    </form>
  );
}
