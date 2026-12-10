/**
 * Local rebuild on slicing trees (docs/layout-algorithm.md §6). A layout is one
 * or more regions: slicing trees laid out in fixed rectangles (the slicing
 * layout: one region, the whole canvas; the pinwheel: its five blocks). After a
 * change, the smallest branch around each affected photo is searched again
 * inside its own rectangle, so every other frame stays put; a group whose photos
 * are cropped too much widens to its parent branch, up to the region's root.
 */
import { anneal, type SearchSpace } from "../anneal";
import { cropPercent, frameRatio } from "../crop";
import { addFrame, emptyPacked, type PackedFrames } from "../packed";
import { keepPins } from "../pins";
import type { Random } from "../random";
import { DEFAULT_WEIGHTS, scorePacked, type ScoreWeights } from "../score";
import type { Frame, Frames, Ratios, Rect } from "../types";
import { packTree } from "./frames";
import { applyRandomMove, randomTree, removePhoto, swapPhotos } from "./moves";
import { leafIds, pathOf, ratioOf, replaceAt, subtreeAt, type Path, type Split, type Tree } from "./tree";

/** A slicing tree laid out in a fixed rectangle (canvas fractions). */
export type Region = { tree: Tree; rect: Rect };

/** One step of a change: a swap, one photo removed, one photo added, or one photo given a new shape (overwritten). */
export type SingleChange =
  | { kind: "swap"; a: string; b: string }
  | { kind: "remove"; id: string }
  | { kind: "add"; id: string }
  | { kind: "replace"; id: string };

export type LocalResult =
  | {
      kind: "done";
      trees: Tree[];
      frames: Frames;
      rebuilt: Set<string>;
      /** A group still over-cropped at its region's root: nothing wider to try inside the region. */
      exhausted: boolean;
      /** The photos pinned to their place (a swap's two photos, a replaced photo). */
      pins: string[];
    }
  /** A remove took a region's only photo. */
  | { kind: "emptied" };

/** The local rebuild leaves out the file-order part of the score: a swap is the user's order, an added photo goes where it fits. */
export const LOCAL_WEIGHTS: ScoreWeights = { ...DEFAULT_WEIGHTS, order: 0 };

/** A group's search is shorter than a whole layout's: it has few photos to place. */
const localIterations = (photoCount: number) => (photoCount < 2 ? 0 : 300 + 60 * photoCount);

/** A branch to rebuild: its region, and its path from the region's root. */
type Spot = { region: number; path: Path };

const SPLITS: readonly Split[] = ["side-by-side", "stacked"];

/** An added photo tries this many of its best spots before a group is left over-cropped at a region's root. */
const ADD_TRIES = 4;

/**
 * A photo's leaf, as its place in the tree's leaf order (left to right / top to
 * bottom). Flips don't change it, nor do the other photos moving on the same side
 * of it, so the search keeps room around a pinned photo. Its path from the root
 * would freeze nearly every branch of a small group (tried: a swap then always widened).
 */
export const leafKey = (tree: Tree, photo: string) => String(leafIds(tree).indexOf(photo));

export function rebuildRegions(
  regions: readonly Region[],
  frames: Frames,
  change: SingleChange,
  ratios: Ratios,
  canvasRatio: number,
  rng: Random,
  overCrop: number,
): LocalResult {
  const original = regions.map((r) => r.tree);
  const locate = (photo: string): Spot => {
    for (let region = 0; region < original.length; region++) {
      const path = pathOf(original[region], photo);
      if (path) return { region, path };
    }
    throw new Error(`Photo not in the layout: ${photo}`);
  };
  const parent = ({ region, path }: Spot): Spot => ({ region, path: path.slice(0, -1) });
  const scoreOf = (packed: PackedFrames) => scorePacked(packed, ratios, canvasRatio, LOCAL_WEIGHTS).total;

  /** A branch's rectangle, from the frames before the change: it stays fixed. */
  const rectOf = ({ region, path }: Spot): Rect => {
    if (path.length === 0) return regions[region].rect;
    return boundingBox(leafIds(subtreeAt(original[region], path)).map((id) => frames[id]));
  };

  /** Searches the groups again, widening each over-cropped one, from the trees and frames after the change. */
  const settle = (trees: Tree[], current: Frames, groups: Spot[], pins: string[], fromCurrent: boolean): LocalResult => {
    const search = (spot: Spot) => {
      const subtree = subtreeAt(trees[spot.region], spot.path);
      const ids = leafIds(subtree);
      const inGroup = new Set(ids);
      const rect = rectOf(spot);
      const others = Object.keys(current).filter((id) => !inGroup.has(id));
      const fixed = emptyPacked(others.length + ids.length);
      for (const id of others) addFrame(fixed, id, current[id].x, current[id].y, current[id].w, current[id].h);
      const space: SearchSpace<Tree> = {
        start: fromCurrent ? () => subtree : (r) => randomTree(ids, r, (rect.w * canvasRatio) / rect.h),
        move: keepPins(applyRandomMove, leafKey, pins.filter((p) => inGroup.has(p))),
        frames: (tree) => {
          const packed = { ids: fixed.ids.slice(), rects: fixed.rects.slice() };
          packTree(tree, ratios, rect, packed);
          return packed;
        },
      };
      const best = anneal(space, scoreOf, ids.length, rng, localIterations(ids.length))!;
      const over = ids.some((id) => cropPercent(ratioOf(id, ratios), frameRatio(best.frames[id], canvasRatio)) > overCrop);
      return { ids, tree: best.state, frames: best.frames, over };
    };

    const rebuilt = new Set<string>();
    let exhausted = false;
    let queue = outermost(groups);
    while (queue.length > 0) {
      const [spot, ...rest] = queue;
      const result = search(spot);
      if (result.over && spot.path.length > 0) {
        queue = outermost([parent(spot), ...rest]);
        continue;
      }
      if (result.over) exhausted = true;
      trees[spot.region] = replaceAt(trees[spot.region], spot.path, result.tree);
      for (const id of result.ids) {
        current[id] = keepCrop(result.frames[id], current[id]);
        rebuilt.add(id);
      }
      queue = rest;
    }
    return { kind: "done", trees, frames: current, rebuilt, exhausted, pins };
  };

  // Apply the change to the trees; the groups start at the smallest branch around each affected photo.
  const trees = [...original];
  const current: Frames = { ...frames };
  if (change.kind === "swap") {
    const a = locate(change.a);
    const b = locate(change.b);
    for (const region of new Set([a.region, b.region])) trees[region] = swapPhotos(trees[region], change.a, change.b);
    return settle(trees, current, [parent(a), parent(b)], [change.a, change.b], true);
  }
  if (change.kind === "replace") {
    // Same tree, new ratio for the photo: its group is searched again with the photo pinned (M23c).
    return settle(trees, current, [parent(locate(change.id))], [change.id], true);
  }
  if (change.kind === "remove") {
    const spot = locate(change.id);
    const rest = removePhoto(trees[spot.region], change.id);
    if (rest === null) return { kind: "emptied" };
    trees[spot.region] = rest;
    delete current[change.id];
    return settle(trees, current, [parent(spot)], [], false);
  }
  // Add: the best spot first; when its group widens to a region's root and is still over-cropped,
  // the next best spots are tried before giving up (a pinwheel would then rebuild the whole canvas).
  let first: LocalResult | null = null;
  for (const spot of bestLeavesFor(change.id, original, frames, ratios, scoreOf, locate).slice(0, ADD_TRIES)) {
    const tried = [...original];
    tried[spot.spot.region] = replaceAt(tried[spot.spot.region], spot.spot.path, spot.tree);
    const result = settle(tried, { ...frames }, [spot.spot], [], false);
    if (result.kind === "done" && !result.exhausted) return result;
    first ??= result;
  }
  if (!first) throw new Error("Cannot add a photo to an empty layout");
  return first;
}

/**
 * Where an added photo fits: for each leaf, the best way to split its frame in two (side by side
 * or stacked, before or after) for the new photo and the leaf's own; best leaf first.
 */
function bestLeavesFor(
  photo: string,
  trees: readonly Tree[],
  frames: Frames,
  ratios: Ratios,
  scoreOf: (packed: PackedFrames) => number,
  locate: (photo: string) => Spot,
): { spot: Spot; tree: Tree }[] {
  const ids = Object.keys(frames);
  const best: { spot: Spot; tree: Tree; score: number }[] = [];
  for (const leaf of trees.flatMap((tree) => leafIds(tree))) {
    const fixed = emptyPacked(ids.length + 1);
    for (const id of ids) if (id !== leaf) addFrame(fixed, id, frames[id].x, frames[id].y, frames[id].w, frames[id].h);
    let mine: { spot: Spot; tree: Tree; score: number } | null = null;
    for (const split of SPLITS) {
      for (const children of [[{ photo: leaf }, { photo }], [{ photo }, { photo: leaf }]]) {
        const tree: Tree = { split, children };
        const packed = { ids: fixed.ids.slice(), rects: fixed.rects.slice() };
        packTree(tree, ratios, frames[leaf], packed);
        const score = scoreOf(packed);
        if (!mine || score < mine.score) mine = { spot: locate(leaf), tree, score };
      }
    }
    if (mine) best.push(mine);
  }
  return best.sort((a, b) => a.score - b.score);
}

/** The groups, leaving out any group inside another one (that one rebuilds it too). */
function outermost(spots: readonly Spot[]): Spot[] {
  const inside = (s: Spot, t: Spot) =>
    s.region === t.region && t.path.length <= s.path.length && t.path.every((i, k) => s.path[k] === i);
  return spots.filter((s, i) => !spots.some((t, j) => j !== i && inside(s, t) && (!inside(t, s) || j < i)));
}

function boundingBox(frames: readonly Rect[]): Rect {
  const x = Math.min(...frames.map((f) => f.x));
  const y = Math.min(...frames.map((f) => f.y));
  const right = Math.max(...frames.map((f) => f.x + f.w));
  const bottom = Math.max(...frames.map((f) => f.y + f.h));
  return { x, y, w: right - x, h: bottom - y };
}

/** The new frame, keeping the crop position the photo had (centred for a new photo). */
const keepCrop = (frame: Frame, before: Frame | undefined): Frame => ({
  ...frame,
  cropX: before?.cropX ?? 0.5,
  cropY: before?.cropY ?? 0.5,
});
