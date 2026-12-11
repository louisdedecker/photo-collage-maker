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
import { UNITS, type Unit } from "@/lib/size";

export { UNITS, type Unit };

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

/** A photo's real size after EXIF orientation (M21), by stored file name. */
const photoSizeSchema = z.object({ width: z.number().positive(), height: z.number().positive() });

/**
 * `layout.json`: the imported photos with their real size, and once there is a layout,
 * the system that made it, its frames, and the system's own data (kept as is).
 */
export const layoutFileSchema = z
  .object({
    photos: z.record(z.string(), photoSizeSchema).default({}),
    system: layoutSystem.optional(),
    frames: z.record(z.string(), frameSchema).optional(),
    data: z.unknown().optional(),
  })
  .refine((file) => (file.system === undefined) === (file.frames === undefined), {
    message: "system and frames go together",
  });

export type LayoutFile = z.output<typeof layoutFileSchema>;

/** `presets.json`: the shared presets, a list. */
export const presetSchema = z.object({ name: z.string(), ...size });
export const presetsSchema = z.array(presetSchema);

/** `session.json` (hosted mode, M86): when the session was started, as an ISO date. */
export const sessionFileSchema = z.object({ createdAt: z.iso.datetime() });

export type Settings = z.output<typeof settingsSchema>;
export type SessionFile = z.output<typeof sessionFileSchema>;
export type Preset = z.output<typeof presetSchema>;
