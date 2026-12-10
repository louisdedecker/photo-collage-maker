/** The layout systems, by id (docs/layout-algorithm.md §9). Code outside the engine picks a system here. */
import { pinwheel } from "./pinwheel";
import { slicing } from "./slicing";
import type { LayoutSystem } from "./system";
import type { LayoutSystemId } from "./types";

const SYSTEMS: Record<LayoutSystemId, LayoutSystem> = { pinwheel, slicing };

/** Every system, the default (Pinwheel) first. */
export const LAYOUT_SYSTEM_IDS: readonly LayoutSystemId[] = ["pinwheel", "slicing"];
export const DEFAULT_LAYOUT_SYSTEM: LayoutSystemId = "pinwheel";

export function getLayoutSystem(id: LayoutSystemId): LayoutSystem {
  return SYSTEMS[id];
}
