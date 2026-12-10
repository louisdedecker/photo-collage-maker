"use client";

import { useState } from "react";
import { deletePreset, savePreset } from "@/app/actions/presets";
import type { Preset } from "@/lib/storage";
import { matchingPreset, type PresetRule, type PresetSize } from "@/lib/storage/presets";

/**
 * The shared presets in the settings form (M10, M11, M12): the list, the one the picker shows,
 * and save / delete through the server actions. Call `save` and `remove` inside a transition.
 * `size`: the form's current values, or null while a field isn't a valid number.
 */
export function usePresets(initial: readonly Preset[], size: PresetSize | null) {
  const [presets, setPresets] = useState<readonly Preset[]>(initial);
  // The preset picked or saved last: shown when another preset has the same values.
  const [preferred, setPreferred] = useState<string>();

  const current = size ? matchingPreset(presets, size, preferred) : undefined;

  /** Remembers the picked preset and returns it, so the form can fill its values. */
  function pick(name: string): Preset | undefined {
    setPreferred(name);
    return presets.find((p) => p.name === name);
  }

  /** Saves `size` under `name` (M10); the broken name rule, or null once saved. */
  async function save(name: string, values: PresetSize): Promise<PresetRule | null> {
    const result = await savePreset({ ...values, name });
    if (!result.ok) return result.rule;
    setPresets(result.presets);
    setPreferred(name.trim());
    return null;
  }

  /** Deletes a preset, default ones included (M11). */
  async function remove(name: string): Promise<void> {
    setPresets(await deletePreset(name));
  }

  return { presets, current, pick, save, remove };
}
