/**
 * What the settings form offers, built on the server so the client form doesn't bundle the layout engine.
 * Pass the result from a server component to `SettingsForm`.
 */
import { DEFAULT_LAYOUT_SYSTEM, DEFAULT_ORDER, LAYOUT_SYSTEM_IDS, PHOTO_ORDERS } from "@/lib/layout";
import { DEFAULT_PRESETS, type Settings } from "@/lib/storage";
import type { SettingsChoices } from "./settings-form";

/** Layout systems from the registry (Pinwheel first, M58) and the orders (By file name first, M59). */
export const SETTINGS_CHOICES: SettingsChoices = {
  layoutSystems: LAYOUT_SYSTEM_IDS,
  orders: PHOTO_ORDERS,
};

/** A new project starts with the first default preset, Pinwheel and file-name order. */
export const NEW_PROJECT_SETTINGS: Settings = {
  ...DEFAULT_PRESETS[0],
  name: "",
  layoutSystem: DEFAULT_LAYOUT_SYSTEM,
  order: DEFAULT_ORDER,
};
