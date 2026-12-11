/**
 * What the settings form offers, built on the server so the client form doesn't bundle the layout engine.
 * Pass the result from a server component to `SettingsForm`.
 */
import { DEFAULT_LAYOUT_SYSTEM, DEFAULT_ORDER, LAYOUT_SYSTEM_IDS, PHOTO_ORDERS } from "@/lib/layout";
import { DEFAULT_PRESET, type Settings } from "@/lib/storage";
import { config } from "@/lib/config";
import type { SettingsChoices } from "./settings-form";

/**
 * Layout systems from the registry (Pinwheel first, M58), the orders (By file name first, M59) and
 * the export size limit from `.env` (M68).
 */
export const SETTINGS_CHOICES: SettingsChoices = {
  layoutSystems: LAYOUT_SYSTEM_IDS,
  orders: PHOTO_ORDERS,
  maxExportMp: config.maxExportMp,
};

/** A new project starts with the default preset (A3 landscape), Pinwheel and file-name order. */
export const NEW_PROJECT_SETTINGS: Settings = {
  ...DEFAULT_PRESET,
  name: "",
  layoutSystem: DEFAULT_LAYOUT_SYSTEM,
  order: DEFAULT_ORDER,
};
