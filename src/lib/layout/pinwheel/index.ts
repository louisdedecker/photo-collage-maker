/**
 * The pinwheel layout system (docs/layout-algorithm.md §5): five interlocking
 * blocks, each a slicing layout of its own, so no straight line crosses the
 * canvas. Falls back to the slicing layout when no pinwheel fits or it scores worse.
 */
import { anneal, type SearchSpace } from "../anneal";
import { createRandom, type Random } from "../random";
import { addFrame, emptyPacked, type PackedFrames } from "../packed";
import { scorePacked } from "../score";
import { packTree } from "../slicing/frames";
import { applyRandomMove, insertPhoto, randomTree, removePhoto, swapPhotos } from "../slicing/moves";
import { treeRatio, type Split, type Tree } from "../slicing/tree";
import { keepPins } from "../pins";
import { leafKey, LOCAL_WEIGHTS, rebuildRegions } from "../slicing/local";
import { rebuildSlicing, slicing } from "../slicing";
import { pathOf } from "../slicing/tree";
import { rebuildInSteps, searchSetup, toResult, type LayoutSystem, type RebuildStep } from "../system";
import { photoRatios, type Frames, type Ratios } from "../types";
import { blockRects, solvePinwheel, type PinwheelLines } from "./solve";

/** The five blocks' slicing trees (block order 1–5) and block 5's sides. */
export type PinwheelData = { blocks: Tree[]; lines: PinwheelLines };

const BLOCKS = 5;
const UNIT = { x: 0, y: 0, w: 1, h: 1 };
/** The shape a random start aims for: block 5 in the middle, a bit under a quarter of each side. */
const START_LINES: PinwheelLines = { left: 0.38, right: 0.62, top: 0.38, bottom: 0.62 };
/** Random starts tried before giving up on a pinwheel. */
const START_TRIES = 20;
/** Share of the moves that move a photo to another block. */
const BLOCK_MOVE_SHARE = 0.25;
/** Pinned moves tried from an invalid start (a swap between blocks) before giving up on a whole-canvas rebuild. */
const REPAIR_TRIES = 200;

type Pinwheel = { blocks: Tree[] };

/** A block laid out in the unit square, and its ratio: kept per tree, since a move changes one block only. */
type BlockLayout = { ratio: number; unit: PackedFrames };

/** The blocks from the top-left to the bottom-right (by centre: top first, then left): 1, 2, 5, 4, 3. */
const READING_ORDER = blockRects(START_LINES)
  .map((r, b) => ({ b, x: r.x + r.w / 2, y: r.y + r.h / 2 }))
  .sort((p, q) => p.y - q.y || p.x - q.x)
  .map(({ b }) => b);

/** Where a photo sits: its block, then its leaf in the block. */
const placeKey = ({ blocks }: Pinwheel, photo: string) => {
  const b = blocks.findIndex((block) => pathOf(block, photo) !== null);
  return `${b}:${b < 0 ? "-" : leafKey(blocks[b], photo)}`;
};

/** A start other than random: the search starts from these blocks, and never moves the pinned photos out of their leaf. */
type PinnedStart = { from: Pinwheel; pins: readonly string[] };

/**
 * With `keepOrder`, the start hands the photos (in the given order) to the blocks
 * from the top-left to the bottom-right instead of shuffling them.
 */
function pinwheelSpace(
  ids: readonly string[],
  ratios: Ratios,
  canvasRatio: number,
  keepOrder: boolean,
  pinned?: PinnedStart,
): SearchSpace<Pinwheel> {
  const startRects = blockRects(START_LINES);
  const blockLayouts = new WeakMap<Tree, BlockLayout>();
  const layoutOf = (block: Tree): BlockLayout => {
    let layout = blockLayouts.get(block);
    if (!layout) {
      const unit = emptyPacked(ids.length);
      packTree(block, ratios, UNIT, unit);
      layout = { ratio: treeRatio(block, ratios), unit };
      blockLayouts.set(block, layout);
    }
    return layout;
  };
  const frames = ({ blocks }: Pinwheel): PackedFrames | null => {
    const layouts = blocks.map(layoutOf);
    const solved = solvePinwheel(layouts.map((l) => l.ratio));
    if (!solved) return null;
    const rects = blockRects(solved.lines);
    const packed = emptyPacked(ids.length);
    layouts.forEach(({ unit }, b) => {
      const r = rects[b];
      for (let i = 0; i < unit.ids.length; i++) {
        const u = unit.rects;
        addFrame(packed, unit.ids[i], r.x + u[4 * i] * r.w, r.y + u[4 * i + 1] * r.h, u[4 * i + 2] * r.w, u[4 * i + 3] * r.h);
      }
    });
    return packed;
  };
  const baseMove = (state: Pinwheel, rng: Random) => movePinwheel(state, state.blocks.map((b) => layoutOf(b).unit.ids), rng);
  if (pinned) {
    const move = keepPins(baseMove, placeKey, pinned.pins);
    return {
      // A swap between blocks may leave no valid pinwheel: a few pinned moves usually repair it.
      start(rng) {
        let state = pinned.from;
        for (let i = 0; i < REPAIR_TRIES && !frames(state); i++) state = move(state, rng);
        return frames(state) ? state : null;
      },
      move,
      frames,
    };
  }
  return {
    start(rng) {
      for (let attempt = 0; attempt < START_TRIES; attempt++) {
        const sequence = keepOrder ? ids : shuffle(ids, rng);
        const counts = blockCounts(ids.length, startRects.map((r) => r.w * r.h));
        const blocks: Tree[] = new Array(BLOCKS);
        let from = 0;
        for (const b of keepOrder ? READING_ORDER : startRects.map((_, i) => i)) {
          const r = startRects[b];
          blocks[b] = randomTree(sequence.slice(from, (from += counts[b])), rng, (r.w * canvasRatio) / r.h, keepOrder);
        }
        if (frames({ blocks })) return { blocks };
      }
      return null;
    },
    move: baseMove,
    frames,
  };
}

/** Photos per block, about in proportion to the block's area, at least one each. */
function blockCounts(n: number, areas: number[]): number[] {
  const counts = areas.map((a) => Math.max(1, Math.floor(a * n)));
  // Hand out what's left (or take back what's too much) on the biggest blocks first.
  const order = areas.map((_, i) => i).sort((p, q) => areas[q] - areas[p]);
  let left = n - counts.reduce((s, c) => s + c, 0);
  for (let k = 0; left !== 0; k = (k + 1) % BLOCKS) {
    const i = order[k];
    if (left > 0) {
      counts[i]++;
      left--;
    } else if (counts[i] > 1) {
      counts[i]--;
      left++;
    }
  }
  return counts;
}

function shuffle<T>(items: readonly T[], rng: Random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const SPLITS: readonly Split[] = ["side-by-side", "stacked"];

/** A small change inside one block, or a photo moved to another block. `photos` = each block's photo ids. */
function movePinwheel({ blocks }: Pinwheel, photos: readonly string[][], rng: Random): Pinwheel {
  const total = photos.reduce((s, p) => s + p.length, 0);
  // A random photo, and the block it's in.
  let pick = rng.int(total);
  let from = 0;
  while (pick >= photos[from].length) pick -= photos[from++].length;
  const photo = photos[from][pick];
  const next = [...blocks];

  if (rng.next() >= BLOCK_MOVE_SHARE && photos[from].length > 1) {
    next[from] = applyRandomMove(blocks[from], rng);
    return { blocks: next };
  }
  const to = (from + 1 + rng.int(BLOCKS - 1)) % BLOCKS;
  const rest = removePhoto(blocks[from], photo);
  if (rest === null) {
    // The block's only photo: swap it with one of the other block's, so no block is left empty.
    const other = photos[to][rng.int(photos[to].length)];
    next[from] = swapPhotos(blocks[from], photo, other);
    next[to] = swapPhotos(blocks[to], photo, other);
    return { blocks: next };
  }
  const nodes = 2 * photos[to].length - 1;
  next[from] = rest;
  next[to] = insertPhoto(blocks[to], photo, rng.int(nodes), SPLITS[rng.int(2)], rng.int(2) ? "after" : "before");
  return { blocks: next };
}

export const pinwheel: LayoutSystem = {
  id: "pinwheel",
  arrange(photos, canvasRatio, seed, options = {}) {
    const fallback = slicing.arrange(photos, canvasRatio, seed, options);
    if (photos.length < BLOCKS) return fallback;
    const { ids, weights, ranks, keepOrder } = searchSetup(photos, options);
    const ratios = photoRatios(photos);
    const best = anneal(
      pinwheelSpace(ids, ratios, canvasRatio, keepOrder),
      (frames) => scorePacked(frames, ratios, canvasRatio, weights, ranks).total,
      photos.length,
      createRandom(seed),
    );
    if (!best || best.score > fallback.score) return fallback;
    const { blocks } = best.state;
    const data: PinwheelData = { blocks, lines: solvePinwheel(blocks.map((b) => treeRatio(b, ratios)))!.lines };
    return toResult({ system: "pinwheel", frames: best.frames, data }, photos, canvasRatio, best.score);
  },
  rebuild(layout, change, photos, canvasRatio, seed, options) {
    return rebuildInSteps(
      { pinwheel: rebuildPinwheel, slicing: rebuildSlicing },
      layout,
      change,
      photos,
      canvasRatio,
      seed,
      options,
    );
  },
};

/**
 * One local rebuild step on a pinwheel (docs/layout-algorithm.md §6): inside the
 * blocks' slicing layouts first, each block in its fixed rectangle. When a group
 * is still over-cropped at its block's root, or a block lost its only photo, the
 * whole canvas is rebuilt: a new pinwheel with its blocks re-solved.
 */
const rebuildPinwheel: RebuildStep = (layout, change, photos, canvasRatio, seed, overCrop) => {
  const { blocks, lines } = layout.data as PinwheelData;
  const ratios = photoRatios(photos);
  const rects = blockRects(lines);
  const rng = createRandom(seed);
  const local = rebuildRegions(
    blocks.map((tree, b) => ({ tree, rect: rects[b] })),
    layout.frames,
    change,
    ratios,
    canvasRatio,
    rng,
    overCrop,
  );
  const all = photos.map((p) => p.id);
  if (local.kind === "done" && !local.exhausted) {
    const data: PinwheelData = { blocks: local.trees, lines };
    return { layout: { system: "pinwheel", frames: local.frames, data }, rebuilt: local.rebuilt };
  }
  // Whole canvas. Add and remove: a new layout for all photos, like Rearrange, without the file order.
  if (local.kind === "emptied" || local.pins.length === 0) {
    return { layout: pinwheel.arrange(photos, canvasRatio, seed, { order: "free" }).layout, rebuilt: all };
  }
  // Swap: the search starts from the swapped blocks, the pinned photos stay in their place.
  const best = anneal(
    pinwheelSpace(all, ratios, canvasRatio, false, { from: { blocks: local.trees }, pins: local.pins }),
    (frames) => scorePacked(frames, ratios, canvasRatio, LOCAL_WEIGHTS).total,
    photos.length,
    rng,
  );
  if (!best) {
    // No valid pinwheel keeps the pins: keep the blocks' rebuild, over-crop flagged.
    const data: PinwheelData = { blocks: local.trees, lines };
    return { layout: { system: "pinwheel", frames: local.frames, data }, rebuilt: local.rebuilt };
  }
  const data: PinwheelData = { blocks: best.state.blocks, lines: solvePinwheel(best.state.blocks.map((b) => treeRatio(b, ratios)))!.lines };
  return { layout: { system: "pinwheel", frames: keepCrops(best.frames, layout.frames), data }, rebuilt: all };
};

/** New frames, keeping each photo's crop position. */
function keepCrops(frames: Frames, before: Frames): Frames {
  const kept: Frames = {};
  for (const [id, f] of Object.entries(frames)) kept[id] = { ...f, cropX: before[id]?.cropX ?? 0.5, cropY: before[id]?.cropY ?? 0.5 };
  return kept;
}
