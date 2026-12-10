"use client";

import { Fragment, use, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { browser } from "react-dom";
import { useFormatter, useTranslations } from "next-intl";
import { RefreshCwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DEFAULT_LAYOUT_SYSTEM,
  DEFAULT_ORDER,
  DEFAULT_WEIGHTS,
  edgeToEdgeLines,
  getLayoutSystem,
  LAYOUT_SYSTEM_IDS,
  PHOTO_ORDERS,
  type LayoutSystemId,
  type PhotoOrder,
  type ScoreWeights,
} from "@/lib/layout";
import {
  cropSummary,
  DEFAULT_MIX,
  measureFallbackRate,
  mixShares,
  samplePhotos,
  SHAPE_KINDS,
  shapeKind,
  type ShapeKind,
  type ShapeMix,
} from "./sample";

const RATIOS = [
  { label: "4:3", value: 4 / 3 },
  { label: "3:4", value: 3 / 4 },
  { label: "1:1", value: 1 },
  { label: "3:2", value: 3 / 2 },
  { label: "2:3", value: 2 / 3 },
  { label: "16:9", value: 16 / 9 },
];
/** Index of the "Custom" option in the ratio select, right after the presets. */
const CUSTOM = RATIOS.length;
const UNITS = ["cm", "px"] as const;
type Unit = (typeof UNITS)[number];
const WEIGHT_KEYS = ["ratio", "area", "crossings", "seams", "lines", "order"] as const;
/** Seeds used to measure how often the pinwheel falls back to slicing. */
const FALLBACK_SEEDS = 50;
const SHAPE_HUES: Record<ShapeKind, number> = {
  portrait: 210,
  square: 150,
  landscape: 30,
  panoramaPortrait: 270,
  panoramaLandscape: 330,
};
const MIN_PHOTOS = 2;
const MAX_PHOTOS = 100;

type CustomSize = { width: number; height: number; unit: Unit };
type Settings = {
  system: LayoutSystemId;
  order: PhotoOrder;
  count: number;
  /** The kinds of photo shapes to simulate (ticked); never empty. */
  kinds: readonly ShapeKind[];
  /** How often each kind comes up (slider, 1–10), kept while a kind is unticked. */
  mix: Record<ShapeKind, number>;
  ratioIndex: number;
  custom: CustomSize;
  seed: number;
  weights: ScoreWeights;
};

/** The mix of the ticked kinds only. */
const activeMix = ({ kinds, mix }: Pick<Settings, "kinds" | "mix">): ShapeMix =>
  Object.fromEntries(kinds.map((kind) => [kind, mix[kind]]));

/** Arranges random photo shapes with the chosen layout system. */
function runArrange({ system, order, count, kinds, mix, ratioIndex, custom, seed, weights }: Settings) {
  const photos = samplePhotos(count, seed, activeMix({ kinds, mix }));
  // The unit doesn't matter for the ratio: 64 × 48 cm and 640 × 480 px are both 4:3.
  const canvasRatio = ratioIndex === CUSTOM ? custom.width / custom.height : RATIOS[ratioIndex].value;
  const start = performance.now();
  const result = getLayoutSystem(system).arrange(photos, canvasRatio, seed, { weights, order });
  const time = performance.now() - start;
  return { photos, canvasRatio, result, time, ...cropSummary(result.crops) };
}

type FallbackRate =
  | { status: "idle" }
  | { status: "running"; done: number }
  | { status: "done"; rate: number; for: Settings };

/** Runs the layout system on random photo shapes and draws the frames as coloured rectangles. */
export function LayoutPrototype() {
  // Math.exp / Math.log differ in their last bits between Node and the browser, and the
  // search amplifies that into a different layout: render in the browser only.
  use(browser("arrange() gives different layouts in Node and the browser."));
  const t = useTranslations("Prototype");
  const format = useFormatter();
  const id = useId();
  const [settings, setSettings] = useState<Settings>({
    system: DEFAULT_LAYOUT_SYSTEM,
    order: DEFAULT_ORDER,
    count: 40,
    // Panoramas are off by default: tick them to see how they fit.
    kinds: ["portrait", "square", "landscape"],
    mix: DEFAULT_MIX,
    ratioIndex: 0,
    custom: { width: 64, height: 48, unit: "cm" },
    seed: 1,
    weights: DEFAULT_WEIGHTS,
  });
  const [showLines, setShowLines] = useState(false);
  const [fallback, setFallback] = useState<FallbackRate>({ status: "idle" });
  const measuring = useRef<AbortController | null>(null);
  // Stop a running measurement when the page goes away.
  useEffect(() => () => measuring.current?.abort(), []);
  // Arranging 100 photos takes a few hundred ms: keep the sliders responsive.
  const deferred = useDeferredValue(settings);
  const run = useMemo(() => runArrange(deferred), [deferred]);
  const lines = useMemo(() => edgeToEdgeLines(run.result.layout.frames), [run]);
  const stale = deferred !== settings;

  const update = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));
  const measureFallback = async () => {
    measuring.current?.abort();
    const controller = new AbortController();
    measuring.current = controller;
    const measured = settings;
    setFallback({ status: "running", done: 0 });
    const seeds = Array.from({ length: FALLBACK_SEEDS }, (_, i) => measured.seed + i);
    const rate = await measureFallbackRate(
      measured.system,
      seeds,
      (seed) => runArrange({ ...measured, seed }).result.layout.system,
      (done) => setFallback({ status: "running", done }),
      controller.signal,
    );
    if (rate !== null) setFallback({ status: "done", rate, for: measured });
  };
  const setCustom = (patch: Partial<CustomSize>) =>
    setSettings((s) => ({ ...s, custom: { ...s.custom, ...patch } }));
  const toggleKind = (kind: ShapeKind, on: boolean) =>
    setSettings((s) => ({
      ...s,
      kinds: SHAPE_KINDS.filter((k) => (k === kind ? on : s.kinds.includes(k))),
    }));
  const setMix = (kind: ShapeKind, value: number) =>
    setSettings((s) => ({ ...s, mix: { ...s.mix, [kind]: value } }));
  const setWeight = (key: keyof ScoreWeights, value: number) =>
    setSettings((s) => ({ ...s, weights: { ...s.weights, [key]: value } }));
  const percent = (value: number) =>
    format.number(value, { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const { canvasRatio, photos, result } = run;
  const shares = mixShares(activeMix(settings));
  const overCropped = new Set(result.overCropped);

  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      <aside className="flex w-full shrink-0 flex-col gap-4 border-b p-4 text-sm lg:w-80 lg:border-r lg:border-b-0">
        <div>
          <h1 className="text-base font-semibold">{t("title")}</h1>
          <p className="text-muted-foreground">{t("subtitle")}</p>
        </div>

        <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-2">
          <Label htmlFor={`${id}-system`}>{t("layout")}</Label>
          <select
            id={`${id}-system`}
            name="system"
            value={settings.system}
            onChange={(e) => update({ system: e.target.value as LayoutSystemId })}
            className="h-8 rounded-lg border border-input bg-background px-2 text-foreground"
            data-testid="system"
          >
            {LAYOUT_SYSTEM_IDS.map((system) => (
              <option key={system} value={system}>
                {t(`system.${system}`)}
              </option>
            ))}
          </select>

          <Label htmlFor={`${id}-order`}>{t("order")}</Label>
          <select
            id={`${id}-order`}
            name="order"
            value={settings.order}
            onChange={(e) => update({ order: e.target.value as PhotoOrder })}
            className="h-8 rounded-lg border border-input bg-background px-2 text-foreground"
            data-testid="order"
          >
            {PHOTO_ORDERS.map((order) => (
              <option key={order} value={order}>
                {t(`orderOption.${order}`)}
              </option>
            ))}
          </select>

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
            <option value={CUSTOM}>{t("customRatio")}</option>
          </select>

          {settings.ratioIndex === CUSTOM ? (
            <div className="col-span-2 flex items-center gap-1.5">
                {(["width", "height"] as const).map((side, i) => (
                  <Fragment key={side}>
                    {i === 1 ? (
                      <span aria-hidden className="text-muted-foreground">
                        ×
                      </span>
                    ) : null}
                    <Input
                      type="number"
                      name={side}
                      aria-label={t(side)}
                      autoComplete="off"
                      min={0}
                      step="any"
                      // Uncontrolled, like the photo count: keep what is typed, use it once it's > 0.
                      defaultValue={settings.custom[side]}
                      onChange={(e) => {
                        const n = Number(e.target.value);
                        if (n > 0 && Number.isFinite(n)) setCustom({ [side]: n });
                      }}
                      className="min-w-0 flex-1 font-mono"
                      data-testid={`custom-${side}`}
                    />
                  </Fragment>
                ))}
                <select
                  name="unit"
                  aria-label={t("unit")}
                  value={settings.custom.unit}
                  onChange={(e) => setCustom({ unit: e.target.value as Unit })}
                  className="h-8 shrink-0 rounded-lg border border-input bg-background px-1 font-mono text-foreground"
                >
                  {UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
            </div>
          ) : null}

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

        <fieldset className="grid gap-1.5">
          <legend className="mb-2 font-medium">{t("photoTypes")}</legend>
          {SHAPE_KINDS.map((kind) => {
            const checked = settings.kinds.includes(kind);
            const share = shares[kind];
            return (
              <div key={kind} className="grid grid-cols-[10rem_minmax(0,1fr)_2.5rem] items-center gap-2">
                <label className="flex min-w-0 items-center gap-2">
                  <input
                    type="checkbox"
                    name="kinds"
                    value={kind}
                    checked={checked}
                    // At least one kind stays on: no photos would give an empty collage.
                    disabled={checked && settings.kinds.length === 1}
                    onChange={(e) => toggleKind(kind, e.target.checked)}
                    className="accent-primary"
                  />
                  <span
                    aria-hidden
                    className="size-3 shrink-0 rounded-sm"
                    style={{ background: `hsl(${SHAPE_HUES[kind]} 55% 65%)` }}
                  />
                  <span className="truncate">{t(`legend.${kind}`)}</span>
                </label>
                <input
                  type="range"
                  name={`mix-${kind}`}
                  aria-label={t("typeAmount", { type: t(`legend.${kind}`) })}
                  min={1}
                  max={10}
                  step={1}
                  value={settings.mix[kind]}
                  disabled={!checked}
                  onChange={(e) => setMix(kind, Number(e.target.value))}
                  className="accent-primary disabled:opacity-40"
                />
                <span className="text-right font-mono text-xs tabular-nums text-muted-foreground">
                  {share ? format.number(share, { style: "percent", maximumFractionDigits: 0 }) : "–"}
                </span>
              </div>
            );
          })}
        </fieldset>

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
                // The file-order weight does nothing with the Free order.
                disabled={key === "order" && settings.order === "free"}
                onChange={(e) => setWeight(key, Number(e.target.value))}
                className="accent-primary disabled:opacity-40"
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
            checked={showLines}
            onChange={(e) => setShowLines(e.target.checked)}
            className="accent-primary"
          />
          {t("showLines")}
        </label>

        <dl
          aria-live="polite"
          className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-2 gap-y-1 border-t pt-3"
          data-testid="stats"
        >
          <dt className="text-muted-foreground">{t("madeBy")}</dt>
          <dd data-testid="made-by">{t(`system.${result.layout.system}`)}</dd>
          <dt className="text-muted-foreground">{t("linesAcross")}</dt>
          <dd className="font-mono tabular-nums" data-testid="lines-across">
            {format.number(lines.length)}
          </dd>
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
          <dt className="text-muted-foreground">{t("fallbackRate")}</dt>
          <dd className="flex items-center gap-2" data-testid="fallback-rate">
            {fallback.status === "running" ? (
              <span className="font-mono tabular-nums text-muted-foreground">
                {t("measuring", { done: fallback.done, total: FALLBACK_SEEDS })}
              </span>
            ) : (
              <>
                {fallback.status === "done" && fallback.for === settings ? (
                  <span className="font-mono tabular-nums">
                    {format.number(fallback.rate, { style: "percent", maximumFractionDigits: 0 })}
                  </span>
                ) : null}
                <Button variant="outline" size="sm" onClick={measureFallback}>
                  {t("measure", { count: FALLBACK_SEEDS })}
                </Button>
              </>
            )}
          </dd>
        </dl>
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
            const w = f.w * canvasRatio;
            // The photo's place in file-name order (the samples come sorted), scaled with the frame, capped.
            const fontSize = Math.min(0.04, Math.min(w, f.h) * 0.4);
            return (
              <g key={photo.id}>
                <rect
                  x={f.x * canvasRatio}
                  y={f.y}
                  width={w}
                  height={f.h}
                  fill={`hsl(${hue} 55% ${55 + ((i * 7) % 25)}%)`}
                  stroke={overCropped.has(photo.id) ? "#d97706" : "white"}
                  strokeWidth={overCropped.has(photo.id) ? 0.008 : 0.003}
                  data-testid="frame"
                />
                <text
                  x={f.x * canvasRatio + w / 2}
                  y={f.y + f.h / 2}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={fontSize}
                  fill="rgba(0,0,0,0.55)"
                  className="pointer-events-none select-none font-medium tabular-nums"
                  aria-hidden
                >
                  {i + 1}
                </text>
              </g>
            );
          })}
          {showLines
            ? lines.map((c, i) => (
                <line
                  key={i}
                  x1={c.x1 * canvasRatio}
                  y1={c.y1}
                  x2={c.x2 * canvasRatio}
                  y2={c.y2}
                  stroke="#dc2626"
                  strokeWidth={0.006}
                  data-testid="line-across"
                />
              ))
            : null}
        </svg>
      </main>
    </div>
  );
}
