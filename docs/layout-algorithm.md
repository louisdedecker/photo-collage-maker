# Layout algorithm — the organic collage

How the app turns a set of photos (each with its own shape) into an organic collage that fills the canvas edge to edge, with little cropping.

## 1. Every photo is just a shape

For the layout, a photo is a single number, its **ratio** = width ÷ height.

```
 portrait 2:3      square 1:1      landscape 3:2      panorama 3:1
 ratio 0.67        ratio 1.0       ratio 1.5          ratio 3.0
 ┌────┐            ┌──────┐        ┌─────────┐        ┌─────────────────┐
 │    │            │      │        │         │        │                 │
 │    │            │      │        │         │        └─────────────────┘
 │    │            └──────┘        └─────────┘
 └────┘
```

The canvas has a ratio too: 64 × 48 cm → 1.33 (4:3).

## 2. Two ways to put two shapes together

Any two blocks can be glued **side by side** or **stacked**. The combined block has an exact new ratio, with no cropping:

```
 SIDE BY SIDE (same height)          STACKED (same width)
 ┌────┬────┐                         ┌─────────┐
 │    │    │                         │    A    │
 │ A  │ B  │                         ├─────────┤
 │    │    │                         │    B    │
 └────┴────┘                         └─────────┘
 ratio = A + B                       ratio = 1 ÷ (1/A + 1/B)

 two portraits 0.67 + 0.67 = 1.33    two landscapes 1.5 → 0.75
 → exactly 4:3                       → a portrait-shaped block
```

Glued blocks can be glued again, so the whole collage is a **tree**: photos are the leaves, and each branch says "side by side" or "stacked".

```
                 [side by side]                 ┌──────┬─────────┬─────┐
               /                \               │      │    B    │     │
        [stacked]              [side by side]   │  A   ├────┬────┤  E  │
        /      \               /          \     │      │ C  │ D  │     │
       A    [side by side]  [stacked]      E    ├──────┤    │    │     │
             /    \          /   \              │  F   │    │    │     │
            ...   ...       B  [side by side]   └──────┴────┴────┴─────┘
                               /    \
                              C      D          (illustrative, not exact)
```

Because each glue step keeps proportions, the tree has an exact ratio of its own. **The goal is a tree whose ratio is (almost) the canvas ratio.** Then every photo fits with (almost) no cropping.

## 3. Searching for a good tree

There are astronomically many trees for 40 photos, so the app doesn't try them all. It does a **guided random search**:

```
 1. build a random tree               ┌───────────────────────────┐
                                      │ score it                  │
 2. make a small change  ───────────▶ │  better? keep it          │
    (one of the moves below)          │  worse?  usually undo it  │
                                      └─────────────┬─────────────┘
 3. repeat a few thousand times  ◀──────────────────┘
    (takes well under a second for 100 photos)
```

Small changes ("moves"):

```
 flip a branch                swap two photos             move a photo elsewhere
 ┌───┬───┐    ┌───────┐       ┌───┬───┐    ┌───┬───┐      ┌───┬───┬───┐   ┌───┬───────┐
 │ A │ B │ →  │   A   │       │ A │ B │ →  │ B │ A │      │ A │ B │ C │ → │ A │   B   │
 │   │   │    ├───────┤       │   │   │    │   │   │      │   │   │   │   │   ├───────┤
 └───┴───┘    │   B   │       └───┴───┘    └───┴───┘      └───┴───┴───┘   │   │   C   │
              └───────┘                                                   └───┴───────┘
```

The search accepts an occasional worse step early on, so it doesn't get stuck on the first decent layout ("simulated annealing").

How it's tuned (Task 4, `src/lib/layout/arrange.ts`):
- The random start is **balanced**: photos shuffled, the list cut near its middle, blocks glued side by side when wider than tall. A fully random start gave deep, lopsided trees the small moves couldn't repair (one photo got 50× another's area).
- With the "By file name" order, the start uses the photos in file-name order instead of shuffled, so the search starts close to the wanted order (still balanced, as above). Different seeds still give different results through the moves.
- **3 independent runs**, the best one kept: a single run sometimes gets stuck on a poor layout.
- The equal-areas score has an extra penalty for frames outside ~0.6×–1.6× their fair share, so one oversized photo isn't hidden by the average.
- Measured on 20–100 mixed photos (4:3 canvas): cropping well under 1%, every frame between ~0.4× and ~2.6× its fair share, 100 photos in ~0.4 s.
- Since Task 5b the score is computed on the frames (§9), so it fits every layout system; frames past ~2.5× (or under ~0.4×) their fair share get a steep extra penalty, since M34 allows 3× (⅓×) at most. Measured over 50 seeds of 40 and 100 prototype photos: every frame within ~0.4×–2.7×.

### The score (lower = better)

- **Ratio fit** (weight: highest): how far the tree's ratio is from the canvas ratio. Determines how much cropping is needed.
- **Equal areas** (weight: high): how much photo areas differ from each other. "Every photo gets roughly the same area".
- **No 4-way crossings** (weight: medium): points where four frames meet (a `+`). Crossings make it look like a grid.
- **No long straight seams** (weight: medium): edges that line up across several frames. Long lines look like rows/columns.
- **File order** (weight: low; only with the "By file name" order setting, spec M59): how far each photo sits from its place in file-name order (natural sort). The frames are read from the top-left to the bottom-right (by frame centre), and each photo's place in that reading order is compared with its file rank. The weight is low on purpose: the order bends wherever it clearly costs fit or cropping. With "Free" the weight is 0.
  - How it's measured (Task 5c, `src/lib/layout/score.ts`, `order.ts`): rows about one typical frame high, slanted (one row down = one canvas width across) so a small move of a frame always changes its place a little. A frame's place is its reading key scaled from 0 (first frame) to 1 (last), compared with its file rank (0–1); squared and averaged, scaled so a random order costs about 1. Using the scaled key instead of the exact rank in reading order skips a sort and keeps the search about as fast as before.
  - Default weight 0.5 (40 mixed photos, 4:3, 20 seeds): rank correlation between file order and reading order ~0.86 (Free: ~0), max crop still well under 1%, a 4-way crossing in 2–3 seeds out of 20 (Free: 1–2). Weight 1 gives ~0.88 but doubles the crossings.

```
 grid-like (penalised)             organic (preferred)
 ┌─────┬─────┬─────┐               ┌─────┬───────┬───┐
 │     │     │     │               │     │       │   │
 ├─────┼─────┼─────┤  ← + + long   ├───┬─┴───┬───┤   │  ← only T-junctions,
 │     │     │     │    seam       │   │     │   ├───┤    edges don't line up
 └─────┴─────┴─────┘               └───┴─────┴───┴───┘
```

## 4. Fitting the tree to the canvas (the "little cropping")

The best tree is rarely an exact match. Say the tree has ratio 1.40 and the canvas 1.33: the tree is about 5% too wide.

```
 best tree, ratio 1.40              canvas, ratio 1.33
 ┌──────────────────────┐           ┌────────────────────┐
 │                      │   ──▶     │                    │
 │                      │  squeeze  │                    │
 └──────────────────────┘  width 5% └────────────────────┘
```

The frames are squeezed by that 5% to fill the canvas exactly, and each photo is cropped by about 5% on its sides, centred by default (the user can move the crop afterwards). The search keeps this number small, normally under 3%. A photo is never cropped by more than ~10%.

## 5. The first cut and the pinwheel layout

In this kind of tree the very first cut always runs across the whole canvas:

```
 ┌──────────┬──────────────┐
 │          │              │
 │          │              │   ← the first cut goes from
 │          │              │     top to bottom
 └──────────┴──────────────┘
```

This kind of layout is called a **slicing layout** (every cut runs all the way across the piece it divides). The prototype (Task 5) showed the first cut is visible. The fix is the **pinwheel layout**: five blocks that interlock so that no straight line crosses the canvas.

```
 pinwheel: no straight line crosses it
 ┌───────────┬─────┐
 │     1     │     │
 ├─────┬─────┤  2  │
 │     │  5  │     │
 │  4  ├─────┴─────┤
 │     │     3     │
 └─────┴───────────┘
```

How the pinwheel layout works:
- The canvas is split into the five blocks above. Each block is not one photo but a **slicing layout** of its own (a sub-tree, §2), so every line inside a block stops at the block's edge.
- **Block sizes**: a pinwheel has four inner lines (the left and right, top and bottom of block 5) plus its outer ratio. They are solved from the five blocks' ratios so each block is as close as possible to its sub-tree's ratio. Unlike side by side / stacked, there is no simple sum: it's a small set of equations, solved numerically. What's left over becomes the little cropping (§4).
- **Search**: the same guided random search (§3), with one extra move: move a photo from one block to another.
- **Fallback**: some combinations have no valid pinwheel (a block would get a negative size, e.g. with very few photos). The pinwheel layout then uses the slicing layout instead, and the saved layout says `"system": "slicing"`. It also does so when the pinwheel's score is worse than the slicing layout's.
- **Score**: a new penalty for a line that runs edge to edge across the whole canvas, so a pinwheel wins whenever it works without hurting crops.
- How it's built (Task 5b, `src/lib/layout/pinwheel/`): with height 1, the five block ratios give two linear equations in block 5's top and bottom; the rest (its left and right, the pinwheel's own width) follows, exactly, with no numerical solving. Valid when 0 < top < bottom < 1. The whole pinwheel is then squeezed to the canvas like a slicing tree (§4). The random start gives each block photos in proportion to its area (block 5 in the middle, ~6% of the canvas); a quarter of the moves move a photo to another block (or swap it, if it is its block's only photo).
- Measured (4:3, prototype photo mix, 50 seeds): fallback 0 of 50 for 40 and 100 photos, max crop under 0.5%, no edge-to-edge line. 100 photos in ~0.8 s, the slicing run for the fallback included (slicing alone ~0.45 s).
- The pinwheel layout needs at least 5 photos (one per block); fewer photos always use the fallback.

## 6. Local rebuild (swap, add, remove, replace)

Each branch of the tree is a rectangle on the canvas. To rebuild locally, the app takes the **smallest branch** that contains the affected photo, keeps that rectangle fixed, and runs the same search inside it only.

```
 swap B (portrait) with G (landscape)

 Before                                 After
 ┌────────┬──────────────┬────────┐     ┌────────┬──────────────┬────────┐
 │ ┌──┬──┐│              │        │     │ ┌────┐ │              │        │
 │ │A │B ││      …       │ ┌────┐ │     │ │ A  │ │      …       │ ┌─┬──┐ │
 │ │  │  ││              │ │ G  │ │ ──▶ │ ├────┤ │              │ │ │F │ │
 │ ├──┴──┤│              │ ├──┬─┤ │     │ │ G  │ │              │ │B├──┤ │
 │ │  C  ││              │ │F │H│ │     │ ├────┤ │              │ │ │H │ │
 │ └─────┘│              │ └──┴─┘ │     │ │ C  │ │              │ └─┴──┘ │
 └────────┴──────────────┴────────┘     └────────┴──────────────┴────────┘
   branch 1 rebuilt      untouched        branch 1 rebuilt         branch 2 rebuilt
```

If a photo would be cropped more than ~10% inside its branch, the app moves one level up (a bigger branch, more room) and tries again. The whole canvas is the last resort.

In a pinwheel layout, the rebuild works the same way inside the block's own slicing layout. Widening stops at the whole block; the next step up is the whole canvas (a new pinwheel, its blocks re-solved). A photo added to a pinwheel goes into the block where it fits best.

**Pinned photos (swap).** A swap first exchanges the two photos' leaves in the tree, so each takes the other's place. Both are then **pinned** for that rebuild:
- The search may still flip cuts, resize frames and move or swap the other photos of the group, but never a move that takes a pinned photo out of its leaf (no "swap two photos" or "move a photo elsewhere" involving it; in a pinwheel, no move to another block).
- The search starts from the tree as it is after the swap, not from a random start, so the pinned photos start (and stay) in place.
- Pins hold at every widening step, the whole canvas included (in a pinwheel, the pinned photo stays in its block). Cut flips higher up can still move the photo's area a little (e.g. a left half becoming a top half): "in place" means its leaf in the tree.
- If a pinned photo would still be cropped above ~10%, it keeps its place and gets the over-crop warning (spec M39); its place wins over its crop.
- Pins live only during that rebuild: they aren't saved, and a later Rearrange ignores them.
- Add and remove have no pins: an added photo goes where it fits best.

The local rebuild doesn't use the file-order part of the score: a swap is the user's choice of order, and an added photo goes where it fits best.

How it's built (Task 6, `src/lib/layout/slicing/local.ts`, `pins.ts`, `rebuild.ts`):
- A layout is one or more **regions**: slicing trees in fixed rectangles (slicing: one region, the whole canvas; pinwheel: its five blocks). A group's rectangle is the bounding box of its frames before the change, so it never moves.
- Groups start at the parent branch of each affected photo (a swap: one group per photo, merged when one holds the other). Each group is searched again with the shared search loop, shorter than a full arrange (300 + 60 × photos iterations per run), scored on **all** frames (the fixed ones included), without file order.
- Widening: a group with a photo cropped above 10% is dropped and its parent branch searched instead, from the state before that try. At a region's root: slicing keeps the result (over-crop flagged); pinwheel rebuilds the whole canvas (swap: pinned search from the swapped blocks; add / remove: like Rearrange with the Free order, slicing fallback included).
- **"In its leaf" = the same place in the tree's leaf order** (left to right / top to bottom; pinwheel: same block, same place in it). A move is refused if it changes a pinned photo's place. A first try kept the pinned photo's *path* from the root instead: in a small group almost every branch lies on a pinned path, the search froze and a swap always widened (a 3:2 ↔ 2:3 swap went to the whole canvas).
- Add: the new photo is glued next to the leaf whose frame, split in two (side by side or stacked, before or after), gives the best score; that pair is the group. Several photos: one after another.
  - When that group widens up to its region's root and is still over-cropped, the next best leaves are tried (up to 4) before giving up (Task 18). Without it, adding 3 photos to a 40-photo pinwheel rebuilt the whole canvas 4 times in 30; with it, 0 in 30 (about 70% of the frames unmoved, lowest 42%).
- Crop positions are kept per photo (a swapped photo keeps its own); a new photo starts centred.
- Replace (an overwritten photo, spec M23c, Task 18): its crop goes back to centred. Same proportions (within 0.5%): nothing else changes. New proportions: the same tree, its parent branch searched again with the photo **pinned** like a swapped one, widening as usual.
- Measured (4:3, 40 and 100 mixed photos, 30 random swaps each): usually 4–15 frames rebuilt, under ~130 ms; the 40-photo pinwheel went to the whole canvas 3 times in 30; once in 30 a swapped photo's new frame didn't overlap the other's old frame (a widened group flipped a cut). A group is accepted at up to 10% crop, so a local rebuild can crop more than Rearrange (max ~9–10% vs under 1%).

Each layout system brings its own rebuild (§9): the layout is always rebuilt by the system that made it.

## 7. What gets saved in layout.json

The layout system that made the layout, the computed frames as fractions of the canvas (so the browser and the export draw exactly the same thing), and the system's own data (for slicing and pinwheel: the tree):

```json
{
  "system": "slicing",
  "frames": {
    "IMG_0012.jpg": { "x": 0, "y": 0, "w": 0.5, "h": 1, "cropX": 0.5, "cropY": 0.5 }
  },
  "data": {
    "tree": {
      "split": "side-by-side",
      "children": [
        { "photo": "IMG_0012.jpg" },
        { "split": "stacked", "children": [ { "photo": "IMG_0007.jpg" }, { "photo": "IMG_0031.jpg" } ] }
      ]
    }
  }
}
```

- `cropX` / `cropY` = where the visible window sits inside the photo (0.5 = centred). This is what crop mode changes.
- `layout.json` also holds `photos`: each imported photo's real width and height after EXIF orientation, by file name (e.g. `"IMG_0012.jpg": { "width": 3000, "height": 4000 }`). It's there from the first import; `system`, `frames` and `data` only once there is a layout (Task 11).
- `data` belongs to the system: only that system reads or writes it (§9). A pinwheel's `data` holds its five blocks' sub-trees and its four inner lines.

## 8. How it gets built

- The layout code is a **plain TypeScript module** with no UI and no file access: photos and canvas ratio in, frames out (plus the system's own data, §9). The browser (instant feedback) and the server (export) use the same code.
- The random search uses a **seed**, so the same photos and seed always give the same layout. That makes it testable and lets "Rearrange" offer a different result each click.
  - Only **within one JavaScript engine**: Node and the browser give slightly different `Math.exp` / `Math.log` / `**` results, and the search turns that into a different layout (found in Task 5). So a layout is computed once and **saved** (frames + data in `layout.json`), never recomputed from its seed on the other side.
- **Build it first, as a throwaway prototype:** a page that draws coloured rectangles for 40–100 random photo shapes, with sliders for the score weights. That shows whether the result looks organic before any real screen is built.

## 9. Layout systems

Each way of laying out the photos is a **layout system** behind one interface. Today: `slicing` and `pinwheel`. Later maybe others, e.g. a manual layout (see [briefing_future_features.md](briefing_future_features.md)).

```
            ┌──────────────── layout engine ────────────────┐
 photos ──▶ │  registry: "slicing" ─▶ slicing system         │ ──▶ frames
 canvas     │            "pinwheel" ─▶ pinwheel system ──┐   │     (+ system, data)
 system id  │                              uses slicing ◀┘   │
            │  shared: search loop, frames score, crop, rng  │
            └────────────────────────────────────────────────┘
   collage view, crop mode, export: only ever see frames
```

The interface, in words:
- `id`: the system's name, saved in `settings.json` (which system Rearrange uses) and in `layout.json` (which system made the layout).
- `arrange(photos, canvasRatio, seed, options)` → a layout (Rearrange). `options` holds the score weights and the order setting (`filename` or `free`).
- `rebuild(layout, change, photos, canvasRatio, seed)` → a layout, where `change` is a swap, an add, a remove or a replace (local rebuild, §6).
- A layout = `{ system, frames, data }`; `data` is the system's own and nobody else reads it.

Shared by every system, not repeated:
- crop % and the source rectangle, the seeded random generator;
- the search loop (simulated annealing): a system gives it a random start, a random move and "to frames";
- the score, computed **on frames** (not on a tree), so every system is judged the same way and their results can be compared.

Rules:
- Code outside the engine only uses the registry, frames and crop helpers; it never reads `data`. So a new system can't break the collage view, crop mode or export.
- Adding a system = writing one module that meets the interface and registering it. A new system must provide both `arrange` and `rebuild`.
- A layout is always rebuilt by the system that made it (`layout.system`), even if the project setting changed since.
