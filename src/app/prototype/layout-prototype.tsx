"use client";

import { use, useDeferredValue, useId, useMemo, useState } from "react";
import { browser } from "react-dom";
import { useFormatter, useTranslations } from "next-intl";
import { RefreshCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { arrange } from "@/lib/layout/arrange";
import { DEFAULT_WEIGHTS, type ScoreWeights } from "@/lib/layout/score";
import { cropSummary, firstCuts, samplePhotos, shapeKind, type ShapeKind } from "./sample";

const RATIOS = [
  { label: "4:3", value: 4 / 3 },
  { label: "3:4", value: 3 / 4 },
  { label: "1:1", value: 1 },
  { label: "3:2", value: 3 / 2 },
  { label: "2:3", value: 2 / 3 },
  { label: "16:9", value: 16 / 9 },
];
const WEIGHT_KEYS = ["ratio", "area", "crossings", "seams"] as const;
const SHAPE_HUES: Record<ShapeKind, number> = { portrait: 210, square: 150, landscape: 30, panorama: 330 };
const MIN_PHOTOS = 2;
const MAX_PHOTOS = 100;

type Settings = { count: number; ratioIndex: number; seed: number; weights: ScoreWeights };

/** Runs `arrange` on random photo shapes and draws the frames as coloured rectangles. */
function runArrange({ count, ratioIndex, seed, weights }: Settings) {
  const photos = samplePhotos(count, seed);
  const canvasRatio = RATIOS[ratioIndex].value;
  const start = performance.now();
  const result = arrange(photos, canvasRatio, seed, weights);
  const time = performance.now() - start;
  return { photos, canvasRatio, result, time, ...cropSummary(result.crops) };
}

export function LayoutPrototype() {
  // Math.exp / Math.log differ in their last bits between Node and the browser, and the
  // search amplifies that into a different layout: render in the browser only.
  use(browser("arrange() gives different layouts in Node and the browser."));
  const t = useTranslations("Prototype");
  const format = useFormatter();
  const id = useId();
  const [settings, setSettings] = useState<Settings>({
    count: 40,
    ratioIndex: 0,
    seed: 1,
    weights: DEFAULT_WEIGHTS,
  });
  const [showFirstCut, setShowFirstCut] = useState(false);
  // Arranging 100 photos takes a few hundred ms: keep the sliders responsive.
  const deferred = useDeferredValue(settings);
  const run = useMemo(() => runArrange(deferred), [deferred]);
  const cuts = useMemo(() => firstCuts(run.result.layout), [run]);
  const stale = deferred !== settings;

  const update = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));
  const setWeight = (key: keyof ScoreWeights, value: number) =>
    setSettings((s) => ({ ...s, weights: { ...s.weights, [key]: value } }));
  const percent = (value: number) =>
    format.number(value, { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const { canvasRatio, photos, result } = run;
  const overCropped = new Set(result.overCropped);

  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      <aside className="flex w-full shrink-0 flex-col gap-4 border-b p-4 text-sm lg:w-72 lg:border-r lg:border-b-0">
        <div>
          <h1 className="text-base font-semibold">{t("title")}</h1>
          <p className="text-muted-foreground">{t("subtitle")}</p>
        </div>

        <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-2">
          <Label htmlFor={`${id}-count`}>{t("photos")}</Label>
          <Input
            id={`${id}-count`}
            type="number"
            name="count"
            autoComplete="off"
            min={MIN_PHOTOS}
            max={MAX_PHOTOS}
            // Uncontrolled: typing "100" passes through "1", which is out of range.
            defaultValue={settings.count}
            onChange={(e) => {
              const n = Math.round(Number(e.target.value));
              if (n >= MIN_PHOTOS && n <= MAX_PHOTOS) update({ count: n });
            }}
            className="font-mono"
          />

          <Label htmlFor={`${id}-ratio`}>{t("canvasRatio")}</Label>
          <select
            id={`${id}-ratio`}
            name="ratio"
            value={settings.ratioIndex}
            onChange={(e) => update({ ratioIndex: Number(e.target.value) })}
            className="h-8 rounded-lg border border-input bg-background px-2 font-mono text-foreground"
          >
            {RATIOS.map((r, i) => (
              <option key={r.label} value={i}>
                {r.label}
              </option>
            ))}
          </select>

          <Label htmlFor={`${id}-seed`}>{t("seed")}</Label>
          <div className="flex gap-1.5">
            <Input
              id={`${id}-seed`}
              name="seed"
              type="number"
              autoComplete="off"
              value={settings.seed}
              onChange={(e) => update({ seed: Math.round(Number(e.target.value)) || 0 })}
              className="min-w-0 flex-1 font-mono"
            />
            <Button variant="outline" onClick={() => update({ seed: settings.seed + 1 })}>
              <RefreshCwIcon aria-hidden />
              {t("rerun")}
            </Button>
          </div>
        </div>

        <fieldset className="grid gap-2">
          <legend className="mb-2 font-medium">{t("weights")}</legend>
          {WEIGHT_KEYS.map((key) => (
            <div key={key} className="grid grid-cols-[6.5rem_minmax(0,1fr)_2.5rem] items-center gap-2">
              <Label htmlFor={`${id}-${key}`}>{t(`weight.${key}`)}</Label>
              <input
                id={`${id}-${key}`}
                type="range"
                min={0}
                max={5}
                step={0.1}
                value={settings.weights[key]}
                onChange={(e) => setWeight(key, Number(e.target.value))}
                className="accent-primary"
              />
              <span className="text-right font-mono tabular-nums">
                {format.number(settings.weights[key], { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
              </span>
            </div>
          ))}
          <Button
            variant="ghost"
            size="sm"
            className="justify-self-start"
            onClick={() => update({ weights: DEFAULT_WEIGHTS })}
          >
            {t("resetWeights")}
          </Button>
        </fieldset>

        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={showFirstCut}
            onChange={(e) => setShowFirstCut(e.target.checked)}
            className="accent-primary"
          />
          {t("showFirstCut")}
        </label>

        <dl
          aria-live="polite"
          className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-2 gap-y-1 border-t pt-3"
          data-testid="stats"
        >
          <dt className="text-muted-foreground">{t("maxCrop")}</dt>
          <dd className="font-mono tabular-nums" data-testid="max-crop">
            {percent(run.max)}
          </dd>
          <dt className="text-muted-foreground">{t("medianCrop")}</dt>
          <dd className="font-mono tabular-nums" data-testid="median-crop">
            {percent(run.median)}
          </dd>
          <dt className="text-muted-foreground">{t("overCropped")}</dt>
          <dd className="font-mono tabular-nums">{format.number(overCropped.size)}</dd>
          <dt className="text-muted-foreground">{t("time")}</dt>
          <dd className="font-mono tabular-nums" data-testid="arrange-time">
            {t("milliseconds", { value: run.time })}
          </dd>
        </dl>

        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {(Object.keys(SHAPE_HUES) as ShapeKind[]).map((kind) => (
            <li key={kind} className="flex items-center gap-1.5">
              <span aria-hidden className="size-3 rounded-sm" style={{ background: `hsl(${SHAPE_HUES[kind]} 55% 65%)` }} />
              {t(`legend.${kind}`)}
            </li>
          ))}
        </ul>
      </aside>

      <main className="flex min-w-0 flex-1 items-center justify-center bg-white p-10">
        <svg
          role="img"
          aria-label={t("canvasLabel", { count: photos.length })}
          viewBox={`0 0 ${canvasRatio} 1`}
          className="shadow-[0_1px_12px_rgba(0,0,0,0.06)] motion-safe:transition-opacity"
          style={{
            // As large as fits, at the canvas ratio, so the box (and its shadow) is the canvas.
            width: `min(100%, calc((100vh - 5rem) * ${canvasRatio}))`,
            aspectRatio: canvasRatio,
            opacity: stale ? 0.6 : 1,
          }}
          data-testid="collage"
        >
          {photos.map((photo, i) => {
            const f = result.layout.frames[photo.id];
            const hue = SHAPE_HUES[shapeKind(photo.width / photo.height)];
            return (
              <rect
                key={photo.id}
                x={f.x * canvasRatio}
                y={f.y}
                width={f.w * canvasRatio}
                height={f.h}
                fill={`hsl(${hue} 55% ${55 + ((i * 7) % 25)}%)`}
                stroke={overCropped.has(photo.id) ? "#d97706" : "white"}
                strokeWidth={overCropped.has(photo.id) ? 0.008 : 0.003}
                data-testid="frame"
              />
            );
          })}
          {showFirstCut
            ? cuts.map((c, i) => (
                <line
                  key={i}
                  x1={c.x1 * canvasRatio}
                  y1={c.y1}
                  x2={c.x2 * canvasRatio}
                  y2={c.y2}
                  stroke="#dc2626"
                  strokeWidth={0.006}
                  data-testid="first-cut"
                />
              ))
            : null}
        </svg>
      </main>
    </div>
  );
}
