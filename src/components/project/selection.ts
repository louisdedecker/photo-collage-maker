/**
 * Selection in the left pane (M65): which thumbnails are selected, and which photos a drag onto
 * the work area adds (M64). Pure, so the store and the grid share it.
 */

/** The selected photos, in the order they were selected, and the last one clicked (start of a Shift-click range). */
export type Selection = { selected: readonly string[]; anchor: string | null };

export const NO_SELECTION: Selection = { selected: [], anchor: null };

/** Click: only that one. Cmd-click: adds or takes out that one. Shift-click: the range from the last clicked one. */
export type SelectMode = "single" | "toggle" | "range";

/** The selection after a click on `photo`; `order`: the photos as the grid shows them. */
export function select(selection: Selection, photo: string, mode: SelectMode, order: readonly string[]): Selection {
  if (mode === "toggle") {
    const has = selection.selected.includes(photo);
    return {
      selected: has ? selection.selected.filter((p) => p !== photo) : [...selection.selected, photo],
      anchor: photo,
    };
  }
  if (mode === "range" && selection.anchor !== null) {
    const from = order.indexOf(selection.anchor);
    const to = order.indexOf(photo);
    if (from !== -1 && to !== -1) {
      const [start, end] = from <= to ? [from, to] : [to, from];
      return { selected: order.slice(start, end + 1), anchor: selection.anchor };
    }
  }
  return { selected: [photo], anchor: photo };
}

/**
 * The photos a thumbnail dragged onto the work area adds (M64, M65): every selected photo not in
 * the collage yet when the dragged one is part of the selection, else only the dragged one; none
 * that is already in the collage. In grid order.
 */
export function photosToAdd(
  dragged: string,
  selected: readonly string[],
  placed: ReadonlySet<string>,
  order: readonly string[],
): string[] {
  const chosen = new Set(selected.includes(dragged) ? selected : [dragged]);
  return order.filter((p) => chosen.has(p) && !placed.has(p));
}
