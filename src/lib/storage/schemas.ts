/**
 * Shapes of the files on disk (spec §5 Data, docs/layout-algorithm.md §7), checked with Zod when read.
 * Pure: no file access.
 */
import { z } from "zod";
import {
  DEFAULT_LAYOUT_SYSTEM,
  DEFAULT_ORDER,
  LAYOUT_SYSTEM_IDS,
  PHOTO_ORDERS,
  type LayoutSystemId,
} from "@/lib/layout";

export const UNITS = ["px", "cm"] as const;
export type Unit = (typeof UNITS)[number];

const layoutSystem = z.enum(LAYOUT_SYSTEM_IDS as [LayoutSystemId, ...LayoutSystemId[]]);

const size = {
  width: z.number().positive(),
  height: z.number().positive(),
  unit: z.enum(UNITS),
  dpi: z.number().int().positive(),
};

/** `settings.json`: layout system and order fall back to Pinwheel and file-name order when missing. */
export const settingsSchema = z.object({
  name: z.string(),
  ...size,
  layoutSystem: layoutSystem.default(DEFAULT_LAYOUT_SYSTEM),
  order: z.enum(PHOTO_ORDERS).default(DEFAULT_ORDER),
});

const frameSchema = z.object({
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number(),
  cropX: z.number(),
  cropY: z.number(),
});

/** `layout.json`: the system that made the layout, its frames, and the system's own data (kept as is). */
export const layoutSchema = z.object({
  system: layoutSystem,
  frames: z.record(z.string(), frameSchema),
  data: z.unknown(),
});

/** `presets.json`: the shared presets, a list. */
export const presetSchema = z.object({ name: z.string(), ...size });
export const presetsSchema = z.array(presetSchema);

export type Settings = z.output<typeof settingsSchema>;
export type Preset = z.output<typeof presetSchema>;
