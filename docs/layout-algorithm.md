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
- **3 independent runs**, the best one kept: a single run sometimes gets stuck on a poor layout.
- The equal-areas score has an extra penalty for frames outside ~0.6×–1.6× their fair share, so one oversized photo isn't hidden by the average.
- Measured on 20–100 mixed photos (4:3 canvas): cropping well under 1%, every frame between ~0.4× and ~2.6× its fair share, 100 photos in ~0.4 s.

### The score (lower = better)

- **Ratio fit** (weight: highest): how far the tree's ratio is from the canvas ratio. Determines how much cropping is needed.
- **Equal areas** (weight: high): how much photo areas differ from each other. "Every photo gets roughly the same area".
- **No 4-way crossings** (weight: medium): points where four frames meet (a `+`). Crossings make it look like a grid.
- **No long straight seams** (weight: medium): edges that line up across several frames. Long lines look like rows/columns.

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

## 5. The known limitation: the first cut

In this kind of tree the very first cut always runs across the whole canvas:

```
 ┌──────────┬──────────────┐
 │          │              │
 │          │              │   ← the first cut goes from
 │          │              │     top to bottom
 └──────────┴──────────────┘
```

With 40+ photos of mixed sizes this line is usually hard to spot, but it exists. If the prototype shows it's visible, a fix is a **pinwheel block**: five frames that interlock so that no cut crosses the block. It can be used as an extra kind of branch near the top of the tree.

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

## 6. Local rebuild (swap, add, remove)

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

## 7. What gets saved in layout.json

The tree itself is saved, plus the computed frames as fractions of the canvas, so the browser and the export draw exactly the same thing:

```json
{
  "tree": {
    "split": "side-by-side",
    "children": [
      { "photo": "IMG_0012.jpg" },
      { "split": "stacked", "children": [ { "photo": "IMG_0007.jpg" }, { "photo": "IMG_0031.jpg" } ] }
    ]
  },
  "frames": {
    "IMG_0012.jpg": { "x": 0, "y": 0, "w": 0.5, "h": 1, "cropX": 0.5, "cropY": 0.5 }
  }
}
```

`cropX` / `cropY` = where the visible window sits inside the photo (0.5 = centred). This is what crop mode changes.

## 8. How it gets built

- The layout code is a **plain TypeScript module** with no UI and no file access: photos and canvas ratio in, tree and frames out. The browser (instant feedback) and the server (export) use the same code.
- The random search uses a **seed**, so the same photos and seed always give the same layout. That makes it testable and lets "Auto-arrange" offer a different result each click.
  - Only **within one JavaScript engine**: Node and the browser give slightly different `Math.exp` / `Math.log` / `**` results, and the search turns that into a different layout (found in Task 5). So a layout is computed once and **saved** (tree + frames in `layout.json`), never recomputed from its seed on the other side.
- **Build it first, as a throwaway prototype:** a page that draws coloured rectangles for 40–100 random photo shapes, with sliders for the score weights. That shows whether the result looks organic before any real screen is built.
