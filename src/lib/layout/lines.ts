/**
 * The lines between frames, seen from the frames alone (any layout system).
 * Used by the score (crossings, long seams, edge-to-edge lines) and to draw or
 * test the lines that run across the whole canvas.
 */
import { pack, type PackedFrames } from "./packed";
import type { Frames } from "./types";

/** Two coordinates closer than this (canvas units) are the same point. */
const SAME = 1e-9;
/** Positions are rounded to this grid (canvas units) to find edges on the same line: far finer than any visible difference. */
const GRID_STEPS = 1e7;

/**
 * A maximal straight piece of line between frames, in canvas units (height 1,
 * width = canvas ratio). `at` is its y (horizontal) or x (vertical); it runs
 * from `from` to `to`. `before` / `after` = where cuts meet it from above / below
 * (horizontal) or from the left / right (vertical): its T-junctions.
 */
export type InteriorLine = {
  horizontal: boolean;
  at: number;
  from: number;
  to: number;
  before: number[];
  after: number[];
};

/** Every line inside the canvas (the canvas border left out). */
export function interiorLines(frames: Frames, canvasRatio: number): InteriorLine[] {
  const list = findLines(pack(frames), canvasRatio);
  return Array.from({ length: list.count }, (_, i) => {
    const start = list.start[i];
    const middle = start + list.beforeCount[i];
    return {
      horizontal: list.horizontal[i] === 1,
      at: list.at[i],
      from: list.from[i],
      to: list.to[i],
      before: Array.from(list.junctions.subarray(start, middle)),
      after: Array.from(list.junctions.subarray(middle, middle + list.afterCount[i])),
    };
  });
}

/**
 * The same lines in flat arrays (the search's fast path, no objects): line i is
 * `horizontal[i]`, `at[i]`, `from[i]`, `to[i]`; its junctions sit in `junctions`
 * from `start[i]`: first `beforeCount[i]` before, then `afterCount[i]` after.
 * Reused between calls: only valid until the next call.
 */
export type LineList = {
  count: number;
  horizontal: Uint8Array;
  at: Float64Array;
  from: Float64Array;
  to: Float64Array;
  start: Int32Array;
  beforeCount: Int32Array;
  afterCount: Int32Array;
  junctions: Float64Array;
};

export function findLines({ ids, rects }: PackedFrames, canvasRatio: number): LineList {
  const n = ids.length;
  horizontal.reset(n * 2);
  vertical.reset(n * 2);
  lines.reset(n * 4);
  for (let i = 0; i < n; i++) {
    const x = rects[4 * i];
    const y = rects[4 * i + 1];
    const x0 = x * canvasRatio;
    const x1 = (x + rects[4 * i + 2]) * canvasRatio;
    const y1 = y + rects[4 * i + 3];
    if (y > SAME) horizontal.add(y, x0, x1, true);
    if (y1 < 1 - SAME) horizontal.add(y1, x0, x1, false);
    if (x0 > SAME) vertical.add(x0, y, y1, true);
    if (x1 < canvasRatio - SAME) vertical.add(x1, y, y1, false);
  }
  horizontal.collect(true, lines);
  vertical.collect(false, lines);
  return lines.list;
}

/** The LineList's arrays, grown when needed, plus temporary junction buffers for the line being built. */
class LineBuffer {
  list: LineList = {
    count: 0,
    horizontal: new Uint8Array(0),
    at: new Float64Array(0),
    from: new Float64Array(0),
    to: new Float64Array(0),
    start: new Int32Array(0),
    beforeCount: new Int32Array(0),
    afterCount: new Int32Array(0),
    junctions: new Float64Array(0),
  };
  used = 0;
  before = new Float64Array(0);
  after = new Float64Array(0);
  beforeCount = 0;
  afterCount = 0;

  reset(size: number) {
    this.list.count = 0;
    this.used = 0;
    if (this.list.at.length >= size) return;
    this.list = {
      count: 0,
      horizontal: new Uint8Array(size),
      at: new Float64Array(size),
      from: new Float64Array(size),
      to: new Float64Array(size),
      start: new Int32Array(size),
      beforeCount: new Int32Array(size),
      afterCount: new Int32Array(size),
      junctions: new Float64Array(size),
    };
    this.before = new Float64Array(size);
    this.after = new Float64Array(size);
  }

  /** Starts a new line (its junctions come next). */
  open(horizontal: boolean, at: number, from: number, to: number) {
    const l = this.list;
    const i = l.count++;
    l.horizontal[i] = horizontal ? 1 : 0;
    l.at[i] = at;
    l.from[i] = from;
    l.to[i] = to;
    this.beforeCount = 0;
    this.afterCount = 0;
  }

  junction(after: boolean, at: number) {
    if (after) this.after[this.afterCount++] = at;
    else this.before[this.beforeCount++] = at;
  }

  /** Ends the current line: its junctions go to the list. */
  close() {
    const l = this.list;
    const i = l.count - 1;
    l.start[i] = this.used;
    l.beforeCount[i] = this.beforeCount;
    l.afterCount[i] = this.afterCount;
    for (let k = 0; k < this.beforeCount; k++) l.junctions[this.used++] = this.before[k];
    for (let k = 0; k < this.afterCount; k++) l.junctions[this.used++] = this.after[k];
  }
}

/**
 * Frame edges in flat arrays, reused between calls: edge i lies on line `at[i]`,
 * runs from `from[i]` to `to[i]`, with its frame on the after side (below / right)
 * when `after[i]` is 1. Edges on the same line are grouped with a small hash table
 * (open addressing on the rounded position), each line's edges chained by `next`.
 */
class EdgeList {
  count = 0;
  at = new Float64Array(0);
  from = new Float64Array(0);
  to = new Float64Array(0);
  after = new Uint8Array(0);
  next = new Int32Array(0);
  order = new Int32Array(0);
  /** Hash table: rounded line position and the line's last edge (−1 = empty slot). */
  slotKey = new Int32Array(0);
  slotHead = new Int32Array(0);
  usedSlots = new Int32Array(0);
  used = 0;

  reset(size: number) {
    this.count = 0;
    if (this.at.length < size) {
      this.at = new Float64Array(size);
      this.from = new Float64Array(size);
      this.to = new Float64Array(size);
      this.after = new Uint8Array(size);
      this.next = new Int32Array(size);
      this.order = new Int32Array(size);
      this.usedSlots = new Int32Array(size);
      let slots = 1;
      while (slots < size * 2) slots *= 2;
      this.slotKey = new Int32Array(slots);
      this.slotHead = new Int32Array(slots).fill(-1);
      this.used = 0;
    }
    for (let k = 0; k < this.used; k++) this.slotHead[this.usedSlots[k]] = -1;
    this.used = 0;
  }

  add(at: number, from: number, to: number, after: boolean) {
    const e = this.count++;
    this.at[e] = at;
    this.from[e] = from;
    this.to[e] = to;
    this.after[e] = after ? 1 : 0;
    const key = Math.round(at * GRID_STEPS);
    const mask = this.slotKey.length - 1;
    let slot = Math.imul(key, 0x9e3779b1) & mask;
    while (this.slotHead[slot] !== -1 && this.slotKey[slot] !== key) slot = (slot + 1) & mask;
    if (this.slotHead[slot] === -1) {
      this.slotKey[slot] = key;
      this.usedSlots[this.used++] = slot;
    }
    this.next[e] = this.slotHead[slot];
    this.slotHead[slot] = e;
  }

  /** Joins the edges into maximal lines, with the junctions on each side. */
  collect(horizontal: boolean, into: LineBuffer): void {
    const { order, at, from, to, after, next, slotHead, usedSlots } = this;
    const l = into.list;
    for (let s = 0; s < this.used; s++) {
      // The edges on this line, sorted along it (few, so an insertion sort).
      let size = 0;
      for (let e = slotHead[usedSlots[s]]; e !== -1; e = next[e]) {
        const start = from[e];
        let k = size++;
        while (k > 0 && from[order[k - 1]] > start) {
          order[k] = order[k - 1];
          k--;
        }
        order[k] = e;
      }
      let e = order[0];
      into.open(horizontal, at[e], from[e], to[e]);
      for (let k = 1; k < size; k++) {
        e = order[k];
        const i = l.count - 1;
        const start = from[e];
        if (start <= l.to[i] + SAME) {
          // A cut meets the line where an edge starts inside it.
          if (start > l.from[i] + SAME) into.junction(after[e] === 1, start);
          if (to[e] > l.to[i]) l.to[i] = to[e];
        } else {
          into.close();
          into.open(horizontal, at[e], start, to[e]);
        }
      }
      into.close();
    }
  }
}

const horizontal = new EdgeList();
const vertical = new EdgeList();
const lines = new LineBuffer();

/** Does line i run from one side of the canvas to the other? */
export const isEdgeToEdge = (list: LineList, i: number, canvasRatio: number) =>
  list.from[i] < SAME && list.to[i] > (list.horizontal[i] ? canvasRatio : 1) - SAME;

/** A line on the canvas, in canvas fractions. */
export type Line = { x1: number; y1: number; x2: number; y2: number };

/** The lines that run edge to edge across the whole canvas (the slicing layout's first cut). */
export function edgeToEdgeLines(frames: Frames): Line[] {
  const list = findLines(pack(frames), 1);
  const result: Line[] = [];
  for (let i = 0; i < list.count; i++) {
    if (!isEdgeToEdge(list, i, 1)) continue;
    const at = list.at[i];
    result.push(list.horizontal[i] ? { x1: 0, y1: at, x2: 1, y2: at } : { x1: at, y1: 0, x2: at, y2: 1 });
  }
  return result;
}
