# Tasks

Source: [specs.md](specs.md). Tech: [tech_stack.md](tech_stack.md). Algorithm: [layout-algorithm.md](layout-algorithm.md).

## Feature: Project setup

### Task 1: Create the project
- Spec: §2 Principles, M53, [tech_stack.md](tech_stack.md)
- ✅ Next.js app (TypeScript, App Router, `src/`) created with `npx create-next-app@latest`, npm as package manager
- ✅ Tailwind CSS + shadcn/ui initialised (`npx shadcn@latest init`), lucide-react installed, Geist Sans / Geist Mono wired in the root layout
- ✅ Libraries installed: next-intl, sharp, heic-convert, zod, zustand, @dnd-kit/core
- ✅ next-intl set up with `/messages/en.json` (English only); a first text on the start page comes from it
- ✅ Vitest set up (`npm test`), with one sample test; Playwright set up (`npm run e2e`), with one test that opens the start page
- ✅ ESLint passes (`npm run lint`)
- ✅ `.env.example` with `PROJECTS_DIR=./projects` and `MAX_PHOTOS=100`; a config module reads them (with defaults); `projects/` in `.gitignore`
- ✅ Empty modules for the architecture: `src/lib/storage/` (all file access), `src/lib/layout/` (pure layout engine, no UI, no file access), `src/lib/images/` (sharp: thumbnails, HEIC, export), `src/lib/config.ts`
- **STOP**:
  - ✅ run `npm run dev`, open http://localhost:3000: a page shows a text from `en.json`
  - ✅ run `npm test` and `npm run e2e`: both pass
  - ✅ run `npm run build` and `npm run lint`: both pass

## Feature: Screen scaffold

### Task 2: All screens with placeholder content
- Spec: §4 Screens (Home screen, Settings form, Project screen), M53
- ✅ Home screen: title, [+ New project], a hard-coded list of 3 project names each with a "⋯" menu (Rename, Delete), and the "No projects yet" empty state (toggle via a query param for now)
- ✅ Settings form component: name, preset picker, width × height, unit dropdown (px / cm), DPI, [Save as preset]; [Cancel] [Create] in "new project" mode; no logic
- ✅ "New project" opens the settings form as a dialog; [Create] goes to a placeholder project screen
- ✅ Project screen at `/projects/[name]`: top bar (← Projects, name, size summary placeholder, [Undo rearrange], [Rearrange], [Export]), left pane ~280 px (collapsible "Settings" with the form, counter "0 / 100", drop zone, empty thumbnail grid), work area with a grey placeholder canvas and zoom controls [−] 100% [+] [Fit] at the bottom right, status bar
- ✅ Every visible text comes from `messages/en.json`
- **STOP**:
  - ✅ open the home screen: see the 3 placeholder projects, open a "⋯" menu, see Rename and Delete
  - ✅ add the empty-state param: see "No projects yet" and [+ New project]
  - ✅ click [+ New project]: the settings dialog opens; click [Create]: the project screen opens
  - ✅ on the project screen: open and close "Settings", see the drop zone, zoom controls and status bar; click ← Projects: back home

## Feature: Layout engine (risky core)

### Task 3: Layout tree, ratios and frames
- Spec: M32, M33, M41, §2 Proportions first, §2 Preview = export, [layout-algorithm.md](layout-algorithm.md) §1, §2, §4, §7
- ✅ Types in `src/lib/layout/`: photo (id, width, height), tree (leaf or side-by-side / stacked branch), frame (x, y, w, h as canvas fractions, cropX, cropY), layout (tree + frames), matching `layout.json` §7
- ✅ Tree ratio: side-by-side = sum, stacked = 1 ÷ sum of 1/ratio
- ✅ Tree → frames: fit the tree to the canvas ratio (squeeze), frames fill the canvas exactly with no gaps; default crop centred (0.5, 0.5)
- ✅ Crop % per photo (how much of the photo is cut away to fill its frame)
- ✅ Source rectangle: given a photo's size, its frame and cropX / cropY, the part of the photo to draw; cropX / cropY clamped so the frame is always fully covered (shared by preview, crop mode and export)
- ✅ Seeded random number generator
- ✅ Tests: ratios of known trees, frames sum to the full canvas with no overlap, crop % for a known squeeze, source rectangle for centred and edge crops, clamping
- **STOP**:
  - ✅ run `npm test`: the layout tests pass and their names read as the rules above

### Task 4: Guided random search (Auto-arrange core)
- Spec: M31, M32, M33, M34, M35, M39, [layout-algorithm.md](layout-algorithm.md) §3, §8
- ✅ Random initial tree for N photos, from a seed
- ✅ Moves: flip a branch, swap two photos, move a photo elsewhere
- ✅ Score: ratio fit (highest weight), equal areas (high), 4-way crossings (medium), long straight seams (medium); weights passed as options
- ✅ Simulated annealing loop; `arrange(photos, canvasRatio, seed, weights?)` returns a layout and each photo's crop %; photos over ~10% are flagged, the layout is returned anyway (M39)
- ✅ Tests: same photos + seed give the same layout; different seeds differ; frames fill the canvas; for 40 mixed photos on 4:3 the max crop is under 10% and the median under 3%; no 4-way crossing in typical results; 100 photos arrange in under 1 s; 2 photos with an extreme panorama still return a layout with the flag set
- **STOP**:
  - ✅ run `npm test`: the search tests pass, including the timing test

### Task 5: Layout prototype page
- Spec: M33, M34, M35, §7 open question (pinwheel), [layout-algorithm.md](layout-algorithm.md) §5, §8
- ✅ Throwaway page `/prototype` (dev only): draws the layout as coloured rectangles for 40–100 random photo shapes (portrait, square, landscape, panorama)
- ✅ Controls: number of photos, canvas ratio, seed / [Re-run], sliders for the four score weights
- ✅ Shows max and median crop % and the arrange time
- **STOP**:
  - ✅ open `/prototype`, re-run a few times with 40 and 100 photos: frames fill the canvas, no visible rows or columns, sizes look roughly equal
  - ✅ check whether the first full-canvas cut is visible; decide the pinwheel open question (spec §7) and tell Claude, who updates the spec → visible: Pinwheel layout with Slicing fallback (Task 5b)

### Task 5b: Layout systems (Slicing and Pinwheel)
- Spec: §2 Pluggable layout systems, M32–M35, M39, M55, M56, M57, [layout-algorithm.md](layout-algorithm.md) §5, §7, §9
- ✅ Layout system interface and registry in `src/lib/layout/`: `id`, `arrange(photos, canvasRatio, seed, options)`, `rebuild(...)` (stub until Task 6); a layout = `{ system, frames, data }`
- ✅ Today's engine moved behind the interface as the slicing system (`src/lib/layout/slicing/`): same results, existing tests still pass
- ✅ Shared search loop (simulated annealing) taking a random start, a random move and "to frames" from the system
- ✅ Score computed on frames instead of the tree, plus a new part: penalty for a line edge to edge across the canvas
- ✅ Pinwheel system (`src/lib/layout/pinwheel/`): five blocks, each a slicing sub-tree; block sizes solved from the blocks' ratios; extra move: move a photo to another block
- ✅ Fallback: fewer than 5 photos, no valid pinwheel, or a worse score than the slicing layout → the slicing layout is returned (`system: "slicing"`)
- ✅ The prototype page and `CLAUDE.md` (Architecture) use the registry, not `arrange.ts` directly
- ✅ Tests: for each system: same seed gives the same layout, frames fill the canvas, crop targets of Task 4 hold; pinwheel: no edge-to-edge line when used; fallback with 2 photos and with an extreme panorama; 100 photos in under 1 s for each system
- ✅ Prototype page: "Layout" dropdown (Pinwheel / Slicing), shows which system made the layout, and the fallback rate over 50 seeds
- **STOP**:
  - ✅ run `npm test`: all layout tests pass, including the timing tests
  - ✅ on `/prototype`, Pinwheel with 40 and 100 photos: no line across the whole canvas, the fallback is rare, max crop under 10%
  - ✅ switch to Slicing: looks like before (one line across the canvas)

### Task 5c: File-name order
- Spec: M31, M59, [layout-algorithm.md](layout-algorithm.md) §3
- ✅ Natural sort of photo ids (`IMG_2` before `IMG_10`, case ignored)
- ✅ New score part "file order", computed on frames: reading order (top-left to bottom-right, by frame centre) against file rank; low weight; 0 when the order option is `free`
- ✅ `arrange(…, options)` takes `order: "filename" | "free"` (default `filename`) for both systems; with `filename` the balanced start uses file order instead of a shuffle
- ✅ Tests: with `filename`, sorted photos land mostly top-left to bottom-right (rank correlation clearly positive over several seeds); crop targets of Task 4 still hold; different seeds still give different layouts; with `free`, results are as before
- ✅ Prototype page: sample photos get file names; "Order" dropdown (By file name / Free); photo numbers drawn on the rectangles; slider for the file-order weight
- **STOP**:
  - ✅ run `npm test`: all layout tests pass
  - ✅ on `/prototype` with 40 photos, By file name: the numbers roughly run from the top-left to the bottom-right, crop stays under 10%; next seed: a different layout, same rough order; tune the weight and tell Claude the value to keep → 0.5 kept (1 doubles the 4-way crossings)
  - ✅ switch to Free: the numbers are mixed up

### Task 6: Local rebuild (swap, add, remove)
- Spec: M36, M37, M38, M28, M39, M55, [layout-algorithm.md](layout-algorithm.md) §6 (incl. "Pinned photos"), §9
- ✅ `rebuild(layout, change, …)` for each system, picked by `layout.system`; `change` = swap, add or remove
- ✅ Slicing: find the smallest branch containing the affected photo(s); rerun the search inside that branch's rectangle only
- ✅ Widen step by step (parent branch) while a photo in the group would be cropped above ~10%, up to the whole canvas
- ✅ Pinwheel: same rebuild inside the block's slicing sub-tree; widening stops at the whole block, then the whole canvas; an added photo goes to the block where it fits best
- ✅ Operations: `swapPhotos(layout, a, b)`, `addPhotos(layout, photos)`, `removePhoto(layout, id)`; cut directions inside the group may flip
- ✅ Pinning on swap: exchange the two leaves first, then rebuild with both photos pinned; the search starts from the swapped tree (no random start) and skips any move that takes a pinned photo out of its leaf (pinwheel: or out of its block); pins hold through every widening step, whole canvas included; a pinned photo cropped above ~10% keeps its place and is flagged (M39); pins aren't saved
- ✅ Tests, for both systems: after a swap, each swapped photo sits in the other's old leaf and its new frame overlaps the other photo's old frame (no widening to the whole canvas); with forced widening up to the whole canvas, the swapped photos are still in their new leaves (pinwheel: their blocks); frames outside the rebuilt groups are unchanged; widening happens when a group can't fit; remove and add keep the canvas filled
- ✅ Prototype page: click two rectangles to swap them, buttons to add / remove a random photo
- **STOP**:
  - ✅ run `npm test`: local rebuild tests pass
  - ✅ on `/prototype`, for Pinwheel and Slicing: swap two rectangles: each lands where the other was (numbers show it), only the area around them changes; add and remove a photo: the rest of the collage stays put

## Feature: Projects and presets

### Task 7: Storage layer
- Spec: M1, M2, M3, M4, M6, M9, §2 Files not a database, §5 Data
- ✅ `src/lib/storage/`: the only module that touches the disk, rooted at `PROJECTS_DIR`
- ✅ List projects (folder names, most recently modified first); create (folder + `settings.json` + empty `sources/`, `thumbnails/`, `exports/`); rename folder; delete folder
- ✅ Read / write `settings.json`, `layout.json`, `presets.json`, checked with Zod schemas; `settings.json` holds the layout system (`pinwheel` when missing) and the order (`filename` when missing), `layout.json` holds `system`, `frames` and the system's `data` (layout-algorithm §7)
- ✅ `presets.json` created with the two default presets "Puzzle landscape" 64 × 48 cm 300 dpi and "Puzzle portrait" 48 × 64 cm 300 dpi when missing
- ✅ Name rules: required, unique, none of `/ \ : * ? " < > |`; returns which rule failed
- ✅ Tests on a temp folder: create / list order / rename / delete, each name rule, invalid JSON is rejected, default presets
- **STOP**:
  - ✅ run `npm test`: storage tests pass

### Task 8: Home screen
- Spec: M1, M3, M4, M6, M54, §4 Home screen
- ✅ Home lists real projects from storage, most recently modified first; click opens the project screen
- ✅ "⋯" → Rename: dialog with the new name, name rule errors shown inline
- ✅ "⋯" → Delete: confirmation dialog, then the folder is removed
- ✅ Empty state "No projects yet" + [+ New project] when there are no projects
- ✅ E2E test: rename with a forbidden character shows the error; delete removes the row
- **STOP**:
  - ✅ with an empty `projects/`: see "No projects yet"
  - ✅ create two folders with a `settings.json` by hand (or copy them): both show, newest first
  - ✅ rename one to `a/b`: see the error; rename to an unused name: the folder is renamed on disk
  - ✅ delete one, confirm: the row and folder are gone

### Task 9: New project and the settings form
- Spec: M2, M3, M7, M8, M58, M59, §4 Settings form
- ✅ Size logic: px or cm; in cm, export pixels = cm ÷ 2.54 × DPI (rounded); tests
- ✅ Settings form wired: name, width, height, unit dropdown, DPI, Layout dropdown (Pinwheel / Slicing, from the registry, default Pinwheel); numbers and units formatted through next-intl
- ✅ [Create]: checks the name rules, creates the project, opens the project screen; [Cancel] creates nothing
- **STOP**:
  - ✅ (E2E: e2e/home.spec.ts) click [+ New project], leave the name empty, click [Create]: see the error; use an existing name: see the error
  - ✅ (E2E: e2e/home.spec.ts) enter "Test", 64 × 48 cm, 300 dpi, [Create]: the project screen opens; `projects/Test/` holds `settings.json` (with `pinwheel` as layout system and `filename` as order) and the three empty folders

### Task 10: Presets
- Spec: M9, M10, M11, M12, §4 Settings form
- ✅ Preset picker lists `presets.json`; picking one fills size, unit and DPI
- ✅ [Save as preset]: asks a name, saves current size, unit and DPI to `presets.json`
- ✅ Delete a preset from the picker (default ones included)
- **STOP**:
  - ✅ (Playwright, not kept) in the new-project form pick "Puzzle portrait": 48 × 64 cm, 300 dpi filled in
  - ✅ (Playwright, not kept) save a preset "Small", reopen the form in another project: "Small" is there
  - ✅ (Playwright, not kept) delete "Puzzle landscape": it's gone from the list and from `presets.json`

## Feature: Import photos

### Task 11: Import on the server
- Spec: M18, M19, M20, M21, M23, M23b, M24, §2 Originals untouched, §2 Limits in configuration
- ✅ Import route: receives files, skips non JPG / PNG / WebP / HEIC and counts them
- ✅ HEIC → JPG quality 95 with heic-convert; the JPG is stored as the original
- ✅ Original stored unchanged in `sources/`; thumbnail ~800 px long side in `thumbnails/` with EXIF orientation applied; real width and height after orientation recorded (in `layout.json`, which then holds the photo list even without a tree)
- ✅ Limit check on the whole drop against `MAX_PHOTOS`: refuse all and return how many still fit
- ✅ Same stored name twice in one drop: the later one renamed `-2`, `-3`, …; name already in the project: reported back as a duplicate, not written; overwrite on request
- ✅ Tests with fixture images (rotated JPG, PNG, WebP, HEIC, a .txt): stored files, thumbnail size, dimensions after orientation, skip count, renames, duplicates, limit
- ✅ Task 12: send each drop as one request to `POST /api/projects/<name>/photos` (`files`, with the path inside the dropped folder as file name), since the limit is checked per request (M24); the answer gives `imported`, `skipped`, or the limit numbers for the message
- ✅ Task 13: the answer lists `duplicates` (`file`, stored `name`); for [Overwrite], send those files again with `overwrite` = the stored names (M23)
- ✅ User: overwriting a photo that's already in the collage can change its shape → answered in M23c (local rebuild, photo keeps its place); work added to Task 18
- **STOP**:
  - ✅ (Playwright, not kept) run `npm test`: import tests pass; open `projects/<test>/` from a test run and see the original, thumbnail and dimensions
- ⏱️ Agent time: 6 min

### Task 12: Import from the browser
- Spec: M15, M16, M17, M18, M22, M24, M46, §4 Project screen
- ✅ Drop zone in the left pane and the big drop zone of an empty project accept dropped files and folders (subfolders included)
- ✅ Clicking a drop zone opens a picker for files or a folder
- ✅ Progress bar "Importing 12 / 40…" in the left pane
- ✅ Messages: "3 files skipped (not a supported photo)."; "Only 10 more photos fit (limit 100). This drop has 25."
- ✅ Status bar shows "Saved" after the import is stored
- ✅ E2E test: drop a folder with photos and a .txt, see the progress and the skipped message (`e2e/import.spec.ts`; a real folder drag can't be simulated, so the folder goes through the folder picker and a file drop through a drop event)
- **STOP**:
  - ✅ (E2E: e2e/import.spec.ts) open an empty project: see "Drop photos or a folder here"
  - ✅ drop a folder with subfolders of photos and one .txt: the progress bar counts up, "1 file skipped" shows, files are in `sources/` and `thumbnails/`
  - ✅ (Playwright, not kept) lower `MAX_PHOTOS` in `.env` to 5, drop 10 photos: nothing imported, the limit message shows
- ⏱️ Agent time: 7 min

### Task 13: Thumbnail grid, counter and duplicates
- Spec: M23, M25, M26, §4 Project screen
- ✅ Photo counter "42 / 100" in the left pane
- ✅ Scrollable thumbnail grid of all photos (thumbnails only)
- ✅ Duplicate dialog per file: "[name] already exists." [Overwrite] [Ignore]
- **STOP**:
  - ✅ (E2E: e2e/import.spec.ts) after an import: the grid shows every thumbnail, the counter matches
  - ✅ (E2E: e2e/import.spec.ts) drop the same photo again: the dialog asks; [Ignore] keeps the old one, [Overwrite] replaces it
  - ✅ (E2E: e2e/import.spec.ts) drop `IMG_1.heic` when `IMG_1.jpg` exists: the dialog asks
- ⏱️ Agent time: 5 min

## Feature: Collage in the work area

### Task 14: Rearrange and the collage view
- Spec: M29, M30, M31, M42, M46, M52, M55, M59, M60
- ✅ Rearrange action: runs the project's layout system with its order setting (both from `settings.json`) with a new seed on all photos, saves `layout.json`, status bar "Saved"
- ✅ After the first import (or adding with no layout): dialog "Arrange 40 photos automatically?" [Arrange] [Later]
- ✅ Work area draws the collage from thumbnails using the frames and source rectangles (Task 3)
- ✅ With no layout: empty canvas at the project ratio; [Export] disabled
- ✅ Source pane: thumbnails of photos in the layout greyed out, photos not in it at full colour
- ✅ Task 16: the layout lives in the page props (server), and `rearrangeProject` (`src/app/actions/arrange.ts`) only returns whether it saved: have it return the layout it replaced, for the store's undo (M45)
- **STOP**:
  - ✅ (E2E: e2e/collage.spec.ts) import 40 photos into a new project: the dialog asks; [Later]: an empty canvas at 4:3, Export disabled, every thumbnail at full colour
  - ✅ (E2E: e2e/collage.spec.ts) click [Rearrange]: the collage fills the canvas, photos roughly in file-name order from the top-left; click again: a different layout; reload: the last layout is still there; every thumbnail is greyed out
  - ✅ (E2E: e2e/collage.spec.ts) no line runs across the whole collage (Pinwheel, the default)
- ⏱️ Agent time: 11 min

### Task 15: Zoom and fit
- Spec: M42, M43
- ✅ Collage centred on white with a white margin and a very soft shadow, fit to the screen by default
- ✅ [−] / zoom level / [+] / [Fit] at the bottom right
- **STOP**:
  - ✅ (Playwright, not kept) zoom in and out, see the level change; click [Fit]: the whole collage fits again; resize the window: it stays centred
- ⏱️ Agent time: 5 min

### Task 16: Undo rearrange
- Spec: M45
- ✅ Zustand project store keeps the layout before the last Rearrange, in memory only
- ✅ [Undo rearrange] in the top bar (only right after a Rearrange) and Cmd+Z restore it, one step, no redo, and save
- ✅ Cleared by any other change (swap, crop, import, removal, settings), by closing or reloading the project
- ✅ Tests for the store: undo after arrange, nothing to undo after another change
- ✅ Task 17: after a photo is removed, call the store's `clearUndo()` (M45)
- **STOP**:
  - ✅ (E2E: e2e/collage.spec.ts) Rearrange twice, click [Undo rearrange]: the first layout is back, the button is gone
  - ✅ (E2E: e2e/collage.spec.ts) Rearrange, then reload: no [Undo rearrange]
- ⏱️ Agent time: 3 min

### Task 17: Remove a photo
- Spec: M27, M28, M37
- ✅ Hover a thumbnail: its frame is highlighted in the collage and a × shows
- ✅ × → confirmation; then the original and thumbnail are deleted and the photo removed with a local rebuild; saved
- **STOP**:
  - ✅ (Playwright, not kept) hover a thumbnail: its frame lights up
  - ✅ (Playwright, not kept) click ×, confirm: the photo is gone from the grid, the collage closes the gap, most frames haven't moved, the files are gone from disk
- ⚠️ **Questions**:
  - ✅ Removing a photo sometimes rebuilds the whole collage (all 19 frames in a 20-photo collage; 9 of 40 in a bigger one). This is the Task 6 rule: the rebuilt area grows while a photo would be cropped above ~10%. Is that ok, or should the rebuild stay more local? → ok as is: less cropping matters more than keeping the rest in place
- ⏱️ Agent time: 7 min

### Task 18: Add photos to an existing layout
- Spec: M38, M37, M23c
- ✅ Photos imported while a layout exists are placed with a local rebuild (`addPhotos`), no dialog, saved
- ✅ Overwritten photo in the layout: crop back to centred; new proportions → local rebuild of its group with the photo pinned to its place (a `replacePhoto` next to `swapPhotos` in `src/lib/layout/rebuild.ts`), saved; same proportions → frame unchanged
- **STOP**:
  - ✅ with an arranged collage, drop 3 more photos: they appear in the collage, most other frames stay where they were; their thumbnails are greyed out like the others (M60)
  - ✅ (E2E: e2e/collage.spec.ts) with an arranged collage, overwrite a landscape photo with a portrait one of the same name: it stays in its place with a portrait-shaped frame, most other frames stay where they were
- ⏱️ Agent time: 8 min

### Task 19: Swap photos
- Spec: M36, M37
- ✅ Drag a photo onto another with dnd-kit; the target gets a blue outline
- ✅ Drop: `swapPhotos` with local rebuild, frames animate to their new positions, saved
- ✅ E2E test: drag one frame onto another, both photos changed place
- ✅ After a swap, clear the undo rearrange: call the store's `clearUndo()` (M45, from Task 16)
- **STOP**:
  - ✅ drag a portrait photo onto a landscape one: blue outline on hover, on drop the two swap with an animation, the far side of the collage doesn't move
- ⚠️ **Questions**:
  - ✅ A swapped photo doesn't always land on the other's old place: with 40 mixed photos, about 1 swap in 12 leaves a photo's new frame not touching the other photo's old frame (8 of 87 Pinwheel, 6 of 87 Slicing). The engine keeps the photo at the same place in the tree's leaf order, and a widened group can flip cuts around it (docs/layout-algorithm.md §6). Is that ok, or should a swap keep each photo on (or overlapping) the other's old frame, even if that means more cropping or a wider rebuild? → ok as is
  - ✅ Swaps in a small Pinwheel collage often rebuild the whole canvas: with 20 photos, 11 of 60 swaps moved every frame (40 photos: 1 of 60; Slicing with 20: 1 of 60). The same rule as the Task 17 question (the group widens while a photo would be cropped above ~10%). Is that ok, or should a swap stay more local? → ok as is
- ⏱️ Agent time: 8 min

### Task 20: Over-crop warning
- Spec: M39
- ✅ Photos cropped above ~10% get a warning icon on their frame with "Cropped 14%"
- **STOP**:
  - ✅ (Playwright, not kept) new project with 2 photos, one of them a panorama, Rearrange: the layout fills the canvas and the over-cropped photo shows the warning with its %
- ⏱️ Agent time: 3 min

### Task 21: Crop mode
- Spec: M40, M41
- ✅ Double-click a photo: crop mode, the full photo shows faded outside its frame
- ✅ Drag moves the photo inside the frame, clamped so the frame stays covered
- ✅ Enter or a click outside ends crop mode; cropX / cropY saved to `layout.json`
- ✅ E2E test: double-click, drag, Enter, reload, crop kept
- ✅ After a crop change, clear the undo rearrange: call the store's `clearUndo()` (M45, from Task 16)
- **STOP**:
  - ✅ (E2E: e2e/crop.spec.ts) double-click a photo, drag it: it can't leave a gap; press Enter: saved; reload: the crop is kept
- ⚠️ **Questions**:
  - ✅ Crop mode works with the mouse only (double-click, then drag), like the spec says (M40); a keyboard user can swap photos (Space / arrow keys) but not crop. Is that ok, or should a focused photo also enter crop mode from the keyboard and move with the arrow keys? → mouse only, as in the spec
- ⏱️ Agent time: 8 min

## Feature: Project settings

### Task 22: Settings in the project screen
- Spec: M13, M14, M14b, M46, M58, M59
- ✅ Settings section of the left pane edits name, size, unit, DPI, preset, layout system, order; each change saved immediately ("Saved"); a name change renames the folder (name rules apply)
- ✅ Layout system change: saved, no dialog, the current layout stays; the next Rearrange uses the new system
- ✅ Order change (By file name / Free): saved, no dialog, the current layout stays; the next Rearrange uses it
- ✅ Ratio check: same ratio (e.g. 64 × 48 → 32 × 24 cm) or DPI change keeps the layout; tests
- ✅ Ratio change with a layout: dialog [Rearrange] [Cancel]; Rearrange keeps the change and rebuilds the whole layout (not undoable); Cancel reverts the field
- ✅ Picking a preset changes the size like any field: save it and run the ratio check (M13, M14, from Task 10)
- ✅ After a settings change, clear the undo rearrange: call the store's `clearUndo()` (M45, from Task 16)
- **STOP**:
  - ✅ (Playwright, not kept) change DPI: saved, no dialog
  - ✅ (Playwright, not kept) change 64 × 48 to 32 × 24 cm: no dialog, layout kept
  - ✅ (Playwright, not kept) change to 50 × 50 cm: the dialog asks; [Cancel] puts the old value back; [Rearrange] gives a square collage
  - ✅ switch Layout to Slicing: the collage doesn't change; click [Rearrange]: one line runs across the whole collage; swap two photos: only the area around them changes (the Playwright run checked the first two parts: layout.json unchanged after the switch, an edge-to-edge line after Rearrange; the swap needs your eye)
- ⏱️ Agent time: 19 min

### Task 23: Low-resolution warning
- Spec: M44, M14b
- ✅ Effective DPI per photo: the original's pixels used for its source rectangle ÷ its frame size in inches at export; tests
- ✅ ⚠ on the photo in the collage and in the source pane when below the project DPI, tooltip "Only 180 dpi at this size"
- ✅ Recomputed after any settings, swap, crop or layout change
- **STOP**:
  - ✅ import a small photo (e.g. 640 × 480) into a 64 × 48 cm 300 dpi project, arrange: ⚠ on it in both places with its dpi; change the size to 8 × 6 cm: the warning goes away (the Playwright run, not kept, with 640 × 480 + nine 4000 × 3000 photos: ⚠ in both places, tooltip "Only 51 dpi at this size"; at 16 × 12 cm its frame was half the canvas wide, so it still showed "Only 203 dpi"; at 8 × 6 cm the warning went away. How the ⚠ and its tooltip look needs your eye)
- ⚠️ **Questions**:
  - ✅ A 640 px wide photo reaches 300 dpi only in a frame up to 5.4 cm wide, so at 16 × 12 cm the warning goes away only when its frame is at most a third of the canvas wide. Change the STOP step to a smaller size (e.g. 8 × 6 cm), or keep it and test with enough photos? → use 8 × 6 cm in the STOP step
- ⏱️ Agent time: 3 min

## Feature: Export

### Task 24: Export on the server
- Spec: M47, M48, M49, §2 Preview = export, §2 Originals untouched
- ✅ Export route: for each frame, sharp reads the original, applies EXIF orientation, extracts the source rectangle, resizes to the frame's pixels; all composited on a canvas at full pixel size
- ✅ JPG quality 95, sRGB, DPI written in the file; no margin, border or gap
- ✅ Saved as `exports/exported_YYYY-MM-DD_HH-mm.jpg`; earlier exports kept
- ✅ Tests: output size matches settings (e.g. 64 × 48 cm 300 dpi → 7559 × 5669 px), density metadata = DPI, file name format, a known 2-photo layout gives the expected pixel colours at frame centres
- **STOP**:
  - ✅ run `npm test`: export tests pass
- ⏱️ Agent time: 4 min

### Task 25: Export from the browser
- Spec: M50, M51, M52
- ✅ [Export] turns into a progress bar, then "Exported exported_2026-12-10_14-32.jpg" with [Download] that downloads the file through the browser
- ✅ Status bar shows the last export's file name (latest file in `exports/`)
- ✅ [Export] unavailable while there is no layout
- ✅ E2E test: export, then download
- **STOP**:
  - ✅ (E2E: e2e/export.spec.ts) in an arranged 64 × 48 cm 300 dpi project click [Export]: progress, then the message and [Download]
  - ✅ download it and open it: 7559 × 5669 px, 300 dpi, same layout and crops as on screen (the E2E run downloads it and checks 7559 × 5669 px, 300 dpi and each frame centre's colour against its plain-colour photo; crops on real photos need your eye)
  - ✅ (E2E: e2e/export.spec.ts) the status bar shows the file name; reload: still shown
- ⏱️ Agent time: 7 min

## After the line

### Task 26: Look and feel
- Spec: S1
- ✅ Theme tokens from the briefing's Design section: neutral light greys, blue accent only for interaction, amber for warnings, red for destructive actions; 14 px base, compact sizes
- ✅ Applied to every screen and dialog
- **STOP**:
  - ✅ click through every screen: only photos are colourful, warnings amber, Delete / Remove red, hover and focus blue (the Playwright run, not kept, checked the computed colours: body 14 px, left pane #fafafa, ⚠ badge #d97706, Delete / Remove buttons and the thumbnail × on hover #dc2626; screenshots show blue focus rings, a blue outline on the hovered thumbnail's frame and on the drag target, a blue edge in crop mode. How it all looks needs your eye)
- ⚠️ **Questions**:
  - ✅ Hovered rows and menu items stay light grey; blue is kept for focus rings, the drag highlight, the hovered photo's frame and crop mode (briefing: blue for interaction only). Ok, or should "hover blue" also mean rows and menu items? → ok as is: hover stays grey
- ⏱️ Agent time: 4 min

### Task 27: Mono numbers and top bar summary
- Spec: S2, S3
- ✅ Dimensions, DPI and the photo counter in Geist Mono
- ✅ Top bar summary "64×48 cm · 300 dpi" from the settings, through translations
- **STOP**:
  - ✅ (Playwright, not kept; first part also in E2E: e2e/project.spec.ts) on the project screen the summary matches the settings and updates when they change (64×48 cm · 300 dpi → DPI 150 → 64×48 cm · 150 dpi → 32 × 24 → 32×24 cm · 150 dpi, still shown after reload)
  - ✅ counter and sizes line up in mono (the Playwright run checked that the top bar summary, the counter, the width and DPI fields and the "px export" line all compute to Geist Mono; how they line up needs your eye)
- ⏱️ Agent time: 2 min

## Feature: Feedback round

### Task 28: Feedback round
- Spec: M28–M31, M38, M39, M45, M50, M58, M60, M62–M65, §Settings form, §Screens/Project screen (from the review of 2026-12-10, `docs/notes.md`)
- Library and collage:
  - ✅ Rearrange builds a layout for the photos in the collage only (photos with a frame), not the whole library; [Rearrange] unavailable while the collage is empty (M31)
  - ✅ Import into an empty collage: "Arrange 40 photos automatically?" [Arrange] arranges the photos of this import only (M29); [Later] leaves them in the library at full colour (M30)
  - ✅ Import into a collage with photos: no automatic placing; "Add 3 photos to the collage?" [Add] places them with the local rebuild (`addPhotos`), [Later] leaves them in the library (M38, M30)
  - ✅ Empty collage with photos in the library: empty canvas with [Add all photos] in its middle, builds a layout with every library photo (M63)
  - ✅ Hover a photo in the collage: × on it; click: out of the collage at once, no confirmation, gap closed by a local rebuild, files kept, thumbnail back to full colour; the last photo leaves an empty collage (M62, M60)
  - ✅ Thumbnail × deletes from the library with confirmation, as today; a photo not in the collage is deleted without a rebuild (M28)
  - ✅ Double-click a thumbnail not in the collage: adds only that photo with the local rebuild (best fit, not the drop point); with an empty collage it starts a new layout; nothing for a greyed thumbnail (M64)
  - ✅ Selection in the left pane: click selects one, Cmd-click toggles one, Shift-click selects a range, blue outline; Escape or a click on empty space clears it (M65)
  - ✅ Drag a thumbnail (dnd-kit) onto the work area: adds that photo, or every selected photo not yet in the collage when it is part of the selection (M64, M65)
  - ✅ Adding or removing a photo ends Undo rearrange (M45)
  - ✅ Unit tests for the arrange / add / remove-from-collage logic in `src/lib/arrange/` (rearrange only placed photos, add keeps the others in place, remove keeps the files)
- Settings:
  - ✅ Layout dropdown with a layout: "Rearrange with Slicing now?" [Rearrange] saves and rebuilds with the new system, [Cancel] puts the dropdown back; without a layout or in the new-project form: saved, no dialog (M58)
  - ✅ [Undo rearrange] after that Rearrange also puts the Layout setting back (M45)
- Warnings and messages:
  - ✅ Over-crop badge above 15% (its own constant; `OVER_CROP` stays 10% for the layout engine), tooltip "18% of the photo is cut off to fit its frame. Rearrange or swap photos to reduce it." (M39)
  - ✅ Export: Sonner toast through shadcn/ui (`npx shadcn add sonner`), bottom-right, ~10 s, "Exported exported_….jpg" with [Download]; the top bar goes back to [Export]; status bar unchanged (M50, M51)
- ✅ E2E tests updated to the new flows: `e2e/collage.spec.ts` (Later, Rearrange, add and remove from the collage), `e2e/export.spec.ts` (toast), `e2e/swap.spec.ts` and `e2e/crop.spec.ts` where they rely on photos being placed by import
- **STOP**:
  - ✅ (E2E: e2e/collage.spec.ts) import 10 photos into a new project, [Later]: empty canvas with [Add all photos], [Rearrange] unavailable, thumbnails at full colour; click [Add all photos]: all 10 in the collage, thumbnails greyed
  - ✅ (E2E: e2e/collage.spec.ts) drop 3 more photos: "Add 3 photos to the collage?"; [Later]: the collage doesn't change, the 3 thumbnails at full colour; [Rearrange]: still only the 10 photos
  - ✅ double-click one of the 3 thumbnails: only that one joins the collage, most frames stay put; Cmd-click the other two, drag one of them onto the work area: both join (the E2E run checked that only the double-clicked photo joins and that the drag adds both selected photos; "most frames stay put" needs your eye: with 10 photos the rebuilt group often widens to the whole canvas, see the question below)
  - ✅ (E2E: e2e/collage.spec.ts) hover a photo in the collage, click its ×: it leaves the collage without a question, the gap closes, its thumbnail is back at full colour, its file is still in `sources/`
  - ✅ (E2E: e2e/collage.spec.ts) thumbnail × on a photo in the collage: confirmation, then it's gone from the library, the collage and the disk
  - ✅ (E2E: e2e/collage.spec.ts) switch Layout to Slicing: the dialog asks; [Cancel]: Pinwheel back, nothing changes; again with [Rearrange]: a Slicing layout; [Undo rearrange]: the old layout and Pinwheel back
  - ✅ a 3:2 photo in a 4:3-ish frame (about 11% crop) shows no badge; a panorama shows "Cropped N%" and the tooltip explains it (the unit test in `tiles.test.ts` checks that an 11% crop gets no badge; the E2E run checks a 1:6 panorama's "Cropped N%" badge and its tooltip text; how the badge and tooltip look needs your eye)
  - ✅ (E2E: e2e/export.spec.ts) click [Export]: progress, then a toast with the file name and [Download] that closes on its own; the top bar shows [Export] again; the status bar shows the file
- ⚠️ **Questions**:
  - ✅ Adding one photo to a 10-photo collage (double-click, drag, [Add]) often moves every frame: the local rebuild widens its group step by step while a photo would be cropped above ~10% (M37), and in a small collage that is quickly the whole canvas. With 40 photos most frames stay put. Ok as is, or should adding allow more crop (e.g. up to the 15% badge limit) before widening, so fewer frames move? → ok as is
- ⏱️ Agent time: 23 min

### Task 29: Find and restore presets
- Spec: M10, M11, M11b, §Settings form
- ✅ [+] button next to the preset picker (beside the bin) opens the "Preset name" row under the picker; the [Save as preset] button at the bottom of the form goes away
- ✅ Picker list ends with "Save current size as preset…" (same row) and "Restore default presets"; both show when the list is empty
- ✅ "Restore default presets" adds back the missing puzzle presets (M9) to `presets.json`, never a duplicate (a pure function next to the list operations in `src/lib/storage/presets.ts`, server action in `src/app/actions/presets.ts`)
- ✅ Unit tests for the restore: none missing, one missing, all missing, a user preset with a default's name kept
- **STOP**:
  - ✅ (Playwright, not kept) delete every preset: the picker still opens and shows "Save current size as preset…" and "Restore default presets"
  - ✅ (Playwright, not kept) click "Restore default presets": "Puzzle landscape" and "Puzzle portrait" are back; click it again: no duplicates
  - ✅ (Playwright, not kept) click [+] next to the picker, enter "Small": it's in the list, in another project too
- ⏱️ Agent time: 3 min

### Task 30: Photo size limit
- Spec: M18b, §2 Limits in configuration
- ✅ The app reads `MAX_PHOTO_MB` from `.env` in `src/lib/config.ts` (default 10 when missing or invalid), like `MAX_PHOTOS`; `.env.example` documents it
- ✅ Import skips files over the limit before preparing them (`src/lib/import/plan.ts`), counted apart from unsupported files; not counted against `MAX_PHOTOS`
- ✅ On import, a photo over the limit shows an error message in the left pane: "2 files skipped (over 10 MB).", through next-intl, next to the unsupported-file message; the limit in the message comes from `MAX_PHOTO_MB`
- ✅ Unit tests: config default and override, a file over the limit skipped, one at the limit imported
- **STOP**:
  - ✅ (Playwright, not kept; `MAX_PHOTO_MB=1` given in the dev server's environment, which Next.js reads like `.env`) set `MAX_PHOTO_MB=1` in `.env`, restart, drop a 3 MB photo and a small one: the small one is imported, "1 file skipped (over 1 MB)." shows
- ⏱️ Agent time: 3 min

### Task 31: Photos used in the top bar
- Spec: S4
- ✅ The top bar summary ends with "· 12 photos used": the number of photos in the collage, through next-intl with a plural ("1 photo used", "0 photos used"), in Geist Mono like the rest of the summary (S2)
- ✅ The number follows the collage at once: import with [Add] / [Arrange], [Add all photos], double-click, drag, × on a collage photo, thumbnail delete, Rearrange, Undo rearrange
- **STOP**:
  - ✅ (E2E: e2e/collage.spec.ts) open a project with 10 photos in the library and none in the collage: the top bar shows "… · 0 photos used"; click [Add all photos]: "… · 10 photos used"
  - ✅ (E2E: e2e/collage.spec.ts) click × on a photo in the collage: "… · 9 photos used"; double-click its thumbnail: "… · 10 photos used"
- ⏱️ Agent time: 2 min

## Feature: Footer, version and languages

### Task 32: "New collage" button
- Spec: M2, M54, §Home screen
- ✅ The home screen's top button and the empty-state button read "+ New collage", the dialog's title reads "New collage" (`messages/en.json`); "Projects", "No projects yet" and the other texts stay
- ✅ E2E tests that look for "New project" updated (`e2e/home.spec.ts` and the others)
- **STOP**:
  - ✅ (E2E: e2e/home.spec.ts) open the home screen: the top button reads [+ New collage]; click it: the dialog is titled "New collage"; create a project: it opens as before
  - ✅ (E2E: e2e/home.spec.ts) with no projects: "No projects yet" and [+ New collage]
- ⏱️ Agent time: 1 min

### Task 33: App version in the footer
- Spec: M67, §Home screen, §Project screen
- ✅ Git pre-commit hook `.githooks/pre-commit` (no new library): raises the patch number in `package.json` and `package-lock.json` (`npm version patch --no-git-tag-version`) and stages both, so every commit, manual ones included, carries a new version
- ✅ `npm install` turns the hook on (`"prepare": "git config core.hooksPath .githooks 2>/dev/null || true"` in `package.json`; does nothing outside a git clone, e.g. a Docker build); turned on in this clone too
- ✅ `implement-task` and `implement-tasks` skills (`.claude/skills/`) and `docs/project_methodology.md`: the hook raises the version at each commit, never bump it by hand, `package.json` / `package-lock.json` in the commit are expected
- ✅ Footer component shared by both screens: the version "v0.1.42" from `package.json`, in Geist Mono (S2), through next-intl
- ✅ Home screen: a footer bar at the bottom with the version at the right; project screen: the version at the right of the status bar, after "Saved · last export"
- **STOP**:
  - ✅ (checked by the Task 33 commit and a scratch repo) make a commit (any change): `package.json`'s version went up by one, in that same commit
  - ✅ (E2E: e2e/home.spec.ts) open the home screen and a project: the footer shows the same version as `package.json`
  - ✅ (Playwright, not kept) run `npm run build`: it passes, and `npm start` shows the version in the footer
- ⏱️ Agent time: 5 min

### Task 34: Language selection (en / fr / nl)
- Spec: M53, M66, §2 Translatable interface, §5 Data
- ✅ `messages/fr.json` and `messages/nl.json` with every key of `en.json`, plurals included; unit test: the three files have the same keys and the same placeholders (`{count}`, …)
- ✅ Pick the language (pure function, test first): the `locale` cookie when it holds `en`, `fr` or `nl`; else the browser's `Accept-Language` (first of French or Dutch, by its order and weights); else English
- ✅ `src/i18n/request.ts` reads the cookie and the header and uses that function (check the Next.js docs in `node_modules/next/dist/docs/` for `cookies()` / `headers()` with `cacheComponents`); `<html lang>` follows the language
- ✅ Language dropdown in the footer next to the version (Task 33), on both screens: "English", "Français", "Nederlands"; picking one saves the `locale` cookie (server action, ~1 year) and refreshes the page in place: the collage, the selection, the open Settings section and any open dialog stay
- ✅ Numbers and units shown through next-intl follow the language (e.g. "64 × 48 cm", decimals with a comma in French and Dutch); the size and DPI inputs keep working as today
- ✅ E2E test `e2e/language.spec.ts`: pick "Français" on the home screen → French texts, still French after a reload and in a project; a browser in Dutch (Playwright `locale: "nl-BE"`) without the cookie → Dutch at the first visit
- ✅ The layout systems are named "Pinwheel" and "Slicing" in every language (`fr.json`, `nl.json`) (from Task 34 question)
- **STOP**:
  - ✅ on the home screen, pick "Français" in the footer: every text is in French, e.g. [+ Nouveau collage]; reload: still French
  - ✅ open a project with a collage, open Settings, pick "Nederlands": every text is in Dutch, the collage and the open Settings section stay as they were
  - ✅ read through the French and Dutch texts on both screens and in the dialogs (import, rename, delete, ratio, export toast): nothing left in English, nothing that reads oddly
  - ✅ (E2E: e2e/language.spec.ts) clear the cookie, set the browser's language to French: the app opens in French; to German: in English
- ⏱️ Agent time: 9 min (+ 1 min fix)
- ⚠️ **Questions**:
  - ✅ The default presets ("Puzzle landscape", …) are data in `presets.json`, so their names stay in English in French and Dutch: translate the defaults (only for new installs / "Restore default presets"), or leave them? → leave them
  - ✅ The layout systems are translated ("Moulinet" / "Découpe", "Windmolen" / "Snijden"): keep that, or keep "Pinwheel" / "Slicing" as names in every language? → "Pinwheel" / "Slicing" in every language
  - ✅ A browser set to "English, then French" opens in English: the first of English, French or Dutch in its list wins (a German-first browser with French second opens in French). Ok? → ok

## Feature: Limits and protection

### Task 35: Export size and DPI limits
- Spec: M68, M69, §2 Limits in configuration, §2 Protected server, §6 Limits on the server
- ✅ `MAX_EXPORT_MP` in `src/lib/config.ts` (default 43, the default puzzle 64 × 48 cm at 300 dpi = 42.85 MP; like `MAX_PHOTO_MB`), documented in `.env.example`
- ✅ Size check in `src/lib/size/` (pure, test first): from width, height, unit and DPI → ok, or which rule broke (DPI outside 72–300, a side over 65,000 px, over `MAX_EXPORT_MP`) with the export pixels and megapixels for the message
- ✅ Settings form (new project and Settings section): messages under the size or DPI, through next-intl (en, fr, nl): "Too big to export: 11,811 × 8,268 px (97.7 MP). Max 43 MP.", "DPI must be between 72 and 300."; [Create] and saving stay unavailable while one shows; a too-big preset fills the form and shows the message; the [+] preset row can't save it
- ✅ Server: `createProject`, `changeSettings` and the preset actions refuse a size or DPI over the limits (the storage schema stays lenient, so old projects still open)
- ✅ Export: `exportProject` and the export route refuse a project over the limits; in the browser [Export] is unavailable with the message as its tooltip
- ✅ Unit tests: limits at, just under and just over each bound; 64 × 48 cm and 48 × 64 cm at 300 dpi pass, in cm and in px (7,559 × 5,669); px and cm give the same verdict
- **STOP**:
  - ✅ (Playwright, not kept) new collage, 64 × 48 cm, DPI 400: "DPI must be between 72 and 300." shows, [Create] is unavailable; DPI 300: it's created
  - ✅ (Playwright, not kept) in Settings, type 100 × 70 cm at 300 dpi: "Too big to export: 11,811 × 8,268 px (97.7 MP). Max 43 MP." shows and the saved size stays after leaving the field
  - ✅ (Playwright, not kept) edit a project's `settings.json` by hand to 600 dpi, open it: the collage shows, Settings shows the message, [Export] is unavailable

### Task 36: Photo pixel limit
- Spec: M70, §6 Photo pixel limit
- ✅ `MAX_PHOTO_MP` in `src/lib/config.ts` (default 100), documented in `.env.example`
- ✅ Import reads each photo's width × height from its header (sharp `metadata()`, no decode) before converting or making the thumbnail, and skips it as `too-many-pixels` when over the limit; not counted against `MAX_PHOTOS`
- ✅ sharp gets `limitInputPixels` set from `MAX_PHOTO_MP` wherever it opens a photo (import, thumbnails, export), as a second guard
- ✅ Left pane message through next-intl (en, fr, nl): "1 file skipped (over 100 megapixels).", next to the other skipped messages
- ✅ Unit tests: a small PNG declaring a huge size is skipped without being decoded; a photo at the limit is imported
- **STOP**:
  - ✅ (Playwright, not kept, through the file picker) (`MAX_PHOTO_MP=1` in `.env`, restart) drop a 12 MP photo and a small one: the small one is imported, "1 file skipped (over 1 megapixels)." shows
- ⏱️ Agent time: 4 min
- ⚠️ **Questions**:
  - ✅ Export opens each original with the same pixel limit (second guard). A photo imported before the limit, or before `MAX_PHOTO_MP` was lowered, that is over it makes the export fail ("Export failed"), with no message naming the photo. Ok as a rare case, or should export skip the limit for photos already in the project? → ok as a rare case, keep it as built

### Task 37: Upload cap
- Spec: M71, M18, M18b
- ✅ The browser leaves out unsupported files and files over `MAX_PHOTO_MB` before uploading (limit passed from the page), and adds them to the skipped counts shown after the import, as today
- ✅ The import route checks `Content-Length` before reading the body: missing, or over `MAX_PHOTOS` × `MAX_PHOTO_MB` + 10 MB → 413; the left pane shows "This drop is too big. Drop fewer photos at a time." (en, fr, nl)
- ✅ Unit tests: the browser filter (sizes, extensions, hidden files); the route answers 413 above the cap without reading the body
- ✅ E2E: a drop with a file over the size limit and a photo: only the photo is uploaded, the skipped message is the same as before
- **STOP**:
  - ✅ (Playwright, not kept, through the folder picker) drop a folder holding photos and a big video (> 100 MB): the import starts at once (the video isn't uploaded), the photos are imported, "1 file skipped" shows
- ⏱️ Agent time: 5 min

### Task 38: One export at a time
- Spec: M72, M50, §6 Waiting export
- ✅ An in-memory queue on the server (one slot, all projects) around `exportProject`; the export route streams a "waiting" step before the progress, `requestExport` passes it on
- ✅ The export button shows "Waiting for another export…" (en, fr, nl) while waiting, then the progress bar as today
- ✅ Unit tests: two exports started together run one after the other; a failed export frees the slot
- **STOP**:
  - ✅ (Playwright, not kept) open two projects in two tabs with big collages, click [Export] in both: the second shows "Waiting for another export…", then exports; both files are in their `exports/`
- ⏱️ Agent time: 4 min

### Task 39: Name length
- Spec: M73, M3, M4, M10
- ✅ Max 100 characters in the name rules (`src/lib/storage/names.ts`) for projects, and in the preset name check; new rule `too-long` with the message "Name is too long (max 100 characters)." (en, fr, nl)
- ✅ Checked on create, rename (home dialog and Settings section) and preset save, in the browser and in the server actions
- ✅ Unit tests: 100 characters accepted, 101 refused, spaces around the name not counted
- **STOP**:
  - ✅ (E2E: e2e/home.spec.ts) new collage with a 101-character name: the message shows, nothing is created; same in the Rename dialog and the preset name row
- ⏱️ Agent time: 2 min

### Task 40: Safe file names in routes
- Spec: M74, §2 Protected server
- ✅ Audit every route and server action that takes a photo, export or project name from the request (`src/app/api/`, `src/app/actions/`): list what each checks today
- ✅ One check in the storage layer (test first): a file name is plain (no `/`, `\`, `..`, leading `.`, no NUL) and every resolved path stays inside `PROJECTS_DIR`, else `StorageError` `not-found`
- ✅ Thumbnail route: only photos in the project's photo list; export download route: only files in `exports/`; both answer 404 otherwise
- ✅ Unit tests: `../settings.json`, `..%2Fsettings.json`, `.hidden`, an absolute path, a name not in the list → not found; a real photo and a real export still served
- **STOP**:
  - ✅ (E2E: e2e/routes.spec.ts) open `/api/projects/<name>/thumbnails/..%2Fsettings.json` and `/api/projects/<name>/exports/..%2F..%2Fpresets.json`: both answer 404
- ⏱️ Agent time: 3 min

### Task 41: Disk-space guard
- Spec: M75, §6 Disk and project checks
- ✅ `MIN_FREE_DISK_MB` in `src/lib/config.ts` (default 1000), documented in `.env.example`
- ✅ `storage.freeSpace()` (Node `fs.statfs` on `PROJECTS_DIR`, no new library)
- ✅ Import route and export refuse before writing when free space minus what they'll write is under the limit; message "Not enough disk space. Free some space and try again." (en, fr, nl) in the left pane / export toast
- ✅ Unit tests: with a fake free space under and over the limit
- **STOP**:
  - ✅ (Playwright, not kept) (`MIN_FREE_DISK_MB` set above the disk's free space in `.env`, restart) drop a photo: the message shows, nothing is imported; click [Export]: the same message
- ⏱️ Agent time: 5 min

### Task 42: Project storage limit
- Spec: M76, §6 Project storage, §6 Disk and project checks
- ✅ `MAX_PROJECT_MB` in `src/lib/config.ts` (default 1500), documented in `.env.example`
- ✅ `storage.projectSize(name)`: bytes in `sources/` and `exports/`
- ✅ `planImport` (pure, test first) refuses a drop whose new bytes (overwrites by difference) would go over, as a whole, like the photo limit; export refused when the project is already over
- ✅ Messages (en, fr, nl): "Only 120 MB left in this project (limit 1,500 MB). This drop is 300 MB.", "This project is full (limit 1,500 MB). Delete photos or old exports."
- **STOP**:
  - ✅ (Playwright, not kept, through the file picker) (`MAX_PROJECT_MB=20`, restart) drop photos for 30 MB: refused with the message, nothing imported; drop 5 MB: imported
- ⏱️ Agent time: 6 min
- ⚠️ **Questions**:
  - ✅ M76 says an export "that would go over" is refused; the task said "when the project is already over", and that's what was built: an export is refused only once `sources/` + `exports/` reach the limit, so the last export can take a project up to one export (≤ ~43 MB) over it. Ok, or should export also count the file it's about to write (as the disk guard does, 1 byte per pixel)? → ok as built

### Task 43: One import at a time
- Spec: M77, M22, §6 Queues
- ✅ Reuse Task 38's queue (one slot for imports, separate from exports) around the import's prepare-and-save loop
- ✅ The import route streams a "waiting" step; the left pane shows "Waiting for another import…" (en, fr, nl), then the usual progress
- ✅ Unit tests: two imports run one after the other; a failed import frees the slot; an import and an export run side by side
- **STOP**:
  - ✅ (Playwright, not kept, through the file picker) in two tabs on two projects, drop 40 photos in each at once: the second shows "Waiting for another import…", then imports
- ⏱️ Agent time: 5 min

## Feature: Hosted mode

The hosted mode is `APP_MODE=hosted_single_session` (spec M80–M101, briefing `docs_ignored/features/hosted_app_v1_briefing.md` (private notes, not in the repository)). The local mode must keep working exactly as today: every task keeps the existing unit and E2E tests green. Server set-up (Docker, Caddy, backups, alerts, benchmark) is outside the task list.

### Task 45: App mode and sessions on the server
- Spec: M80, M82, M86, M95, §5 Data (hosted mode), §6 Hosted mode
- ✅ `APP_MODE` (`local` default, also when missing or unknown; `hosted_single_session`), `SESSION_HOURS` (default 4) and `MAX_SESSIONS` (default 20) in `src/lib/config.ts`, documented in `.env.example` (`APP_MODE=local`, with a comment listing both values)
- ✅ In hosted mode `PROJECTS_DIR` holds one folder per session (`./sessions` on the server); a session's collage is the project named after its session ID, so `sessions/<sessionId>/` holds `settings.json`, `layout.json`, `sources/`, `thumbnails/`, `exports/` and the existing storage, arrange, import and export are reused
- ✅ `src/lib/sessions/` (test first, all file access through `src/lib/storage/`): `createSession` (ID from `crypto.randomUUID()`, `session.json` with `createdAt`, the project with the default settings: "Puzzle landscape" 64 × 48 cm, 300 dpi, Pinwheel, by file name), `findSession` (a well-formed ID whose folder and `session.json` exist and whose `SESSION_HOURS` aren't up, else gone), `countAliveSessions`, `deleteSession`, `expiredSessions`
- ✅ Unit tests: a malformed ID, a missing folder, a session one minute before and one minute after its hours are up; the count ignores expired sessions whose folder is still there; delete removes the whole folder
- **STOP**:
  - ✅ (`APP_MODE` missing from `.env`, restart) `npm test` and `npm run e2e` pass: the local app works as before
  - ✅ (Playwright, not kept) (`APP_MODE=nonsense`, restart) the home screen with the project list shows: an unknown value is the local mode
- ⏱️ Agent time: 5 min
- ⚠️ **Questions**:
  - ✅ M82 asks for a 128-bit ID; the task says `crypto.randomUUID()`, which was built: a v4 UUID has 122 random bits (6 are fixed version bits), still unguessable. Ok, or should the spec say 122 bits (or the ID be 128 random bits in another form)? → ok, keep UUID v4 (spec M82 updated)

### Task 46: Start page and starting a session
- Spec: M81, M82, M83, §4 Start page (hosted mode)
- ✅ `/` in hosted mode: the start page (name, one line, "Your photos are deleted 4 hours after you start." with the hours from `SESSION_HOURS`, [Start a collage], footer); opening it creates nothing
- ✅ Server action `startSession`: refused with "The site is busy. Try again later." when `MAX_SESSIONS` sessions are alive or the disk-space guard (M75) trips; otherwise creates the session and redirects to `/s/<sessionId>`
- ✅ All texts in `messages/en.json`, `fr.json`, `nl.json`
- ✅ Unit tests: the cap at 19, 20 and 21 alive sessions; the disk guard refuses
- ✅ E2E test `e2e/hosted.spec.ts`, the hosted mode's one E2E file (a second Playwright project with its own dev server, port and projects folder, `APP_MODE=hosted_single_session`); later hosted tasks add their cases to it: open `/`, no session folder exists; click [Start a collage]: the address is `/s/<uuid>`, the project screen shows, drop a photo and [Arrange]: the collage shows
- **STOP**:
  - ✅ (E2E: e2e/hosted.spec.ts) (`APP_MODE=hosted_single_session`, restart) open `/`: the start page shows; nothing new in the projects folder
  - ✅ (E2E: e2e/hosted.spec.ts) click [Start a collage]: the project screen at `/s/<id>`, 64 × 48 cm · 300 dpi
  - ✅ (Playwright, not kept) (`MAX_SESSIONS=1`, restart) start a second collage in another window: "The site is busy. Try again later."
- ⏱️ Agent time: 6 min

### Task 47: Session page, gone page, local pages off
- Spec: M84, M90, M91, §4 Gone page (hosted mode)
- ✅ `/s/[sessionId]`: the project screen of the session's collage (the project screen's components reused), only in hosted mode; in local mode it answers "not found"
- ✅ Gone page for an expired, deleted, unknown or malformed session ID: "This collage doesn't exist or was deleted. Collages are deleted 4 hours after they're started." (the hours from `SESSION_HOURS`) [Start a new collage] → `/`, HTTP 404, texts in en / fr / nl
- ✅ In hosted mode the home screen's project list and `/projects/...` answer "not found"
- ✅ E2E cases in `e2e/hosted.spec.ts`: `/s/<random uuid>` and `/s/abc` show the gone page; `/projects/<name>` answers 404; reloading a started session's address shows it again
- **STOP**:
  - ✅ (E2E: e2e/hosted.spec.ts) open a started session's address in another browser: the same collage shows
  - ✅ (E2E: e2e/hosted.spec.ts) (edit its `session.json` `createdAt` to 5 hours ago) reload: the gone page shows
- ⏱️ Agent time: 4 min

### Task 48: Session-scoped server, local features refused
- Spec: M91, M92, M95, M96, §2 Switched off means refused
- ✅ In hosted mode every route and server action that takes a project (import, thumbnails, export, download, settings, photos, arrange) works only on an alive session (`findSession`), else "not found"
- ✅ In hosted mode the server actions create, rename and delete project, and save, delete and restore presets, are refused
- ✅ Limits per session (M96): the photo, size, pixel, export, upload and storage limits count on the session's project; the queues and the disk guard stay shared (no change expected: tests only)
- ✅ Unit tests: each route / action answers "not found" for an expired session; each switched-off action is refused in hosted mode and still works in local mode
- **STOP**:
  - ✅ (E2E: e2e/hosted.spec.ts) with an expired session's ID, `POST /api/projects/<sessionId>/photos` and its thumbnail address answer 404
- ⏱️ Agent time: 6 min

### Task 49: Hosted project screen
- Spec: M85, M92, M93, M94, §4 Project screen (hosted mode)
- ✅ Top bar without "← Projects" and the name; Settings section without the Name field (M93)
- ✅ Preset picker read-only: the two puzzle presets, no [+], no bin, no "Save current size as preset…", no "Restore default presets" (M92)
- ✅ In hosted mode the presets come from the built-in list (`DEFAULT_PRESETS`); `presets.json` is never read or written (M92); unit test: a session's settings form never creates `presets.json`
- ✅ Link notice under the top bar: "Anyone with this link can see your photos. Don't share it." (M85), in en / fr / nl
- ✅ Latest export only: in hosted mode a new export deletes the session's previous one after it's saved (M94); unit test
- ✅ Without the Name field, the hosted settings form still sends the session ID as the name: `saveSettings` refuses any other name in hosted mode (M91, M93, from Task 48)
- **STOP**:
  - ✅ (E2E: e2e/hosted.spec.ts) the project screen shows the link notice, no name, no "← Projects", no Name field; the preset list holds the two puzzle presets only
  - ✅ (E2E: e2e/hosted.spec.ts) export twice: `exports/` holds one file, the latest
- ⏱️ Agent time: 5 min

### Task 50: Time left and Delete now
- Spec: M86, M88, M89, §4 Project screen (hosted mode), §6 Hosted mode
- ✅ Time left in the top bar, from `createdAt` + `SESSION_HOURS`: "Deleted in 3 h 20 min", rounded down to the minute, updated while the page is open; in the last 30 minutes amber (`warning` token) with "Export your collage before it's deleted." (pure countdown text, test first)
- ✅ [Delete now] → "Delete your collage and photos now? This can't be undone." [Delete] [Cancel]; server action `deleteSessionNow` deletes the session folder, then opens `/` with "Your collage and photos were deleted."
- ✅ When the session expires with the page open, the next action or reload shows the gone page
- ✅ Unit tests: countdown texts at 4 h, 3 h 20 min, 31 min, 30 min, 1 min; the action deletes only its own session
- ✅ E2E case in `e2e/hosted.spec.ts`: start a session, [Delete now], [Delete]: the start page with the message; the old address shows the gone page; the session folder is gone
- **STOP**:
  - ✅ the time left reads well in the top bar next to [Delete now]
  - ✅ (E2E: e2e/hosted.spec.ts) (`createdAt` set to 3 h 45 min ago) reload: amber time left and the export warning
- ⏱️ Agent time: 7 min
- ⚠️ **Questions**:
  - ✅ When the hours run out with the page open and nothing is clicked, the top bar stays at "Deleted in less than a minute" until the next action or reload, which then shows the gone page (as the task says). Ok, or should the page switch to the gone page on its own when the time is up? → ok as built

### Task 51: Cleanup of expired sessions
- Spec: M87, M86
- ✅ `src/instrumentation.ts` `register()` (only when `NEXT_RUNTIME === "nodejs"` and in hosted mode): deletes expired sessions' folders once at start, then every 15 minutes
- ✅ Unit tests: the sweep deletes expired sessions only and keeps going when a folder is deleted meanwhile (e.g. by [Delete now])
- ✅ An import or export still running when its session's folder is deleted (sweep or [Delete now]) ends with an error answer, no crash, and writes nothing back (no folder re-created); its queue slot is freed (§6 Hosted mode, expiry during work); unit test
- **STOP**:
  - ✅ (dev server in hosted mode, not kept) (one session's `createdAt` set to 5 hours ago, restart the server) its folder is deleted at start; the other sessions stay
- ⏱️ Agent time: 7 min

### Task 52: Legal page and contact address
- Spec: M97, M98, §4 Legal page (hosted mode)
- ✅ `CONTACT_EMAIL` in `src/lib/config.ts`, empty in `.env.example`
- ✅ `/legal` in hosted mode ("not found" in local mode): "Legal notice and privacy" with the texts of M97, through next-intl (en, fr, nl), its own translated title; the deletion delay comes from `SESSION_HOURS`
- ✅ Contact address: the server sends it in pieces, a small client component puts it together into a `mailto:` link; not shown when `CONTACT_EMAIL` is empty
- ✅ Footer in hosted mode (start page, project screen, gone page, legal page): "Legal" link and the contact address, next to the version and language
- ✅ Unit test: the page's HTML never holds the full address
- **STOP**:
  - ✅ read the legal page in English, French and Dutch: complete, nothing odd
  - ✅ click the contact address: the mail app opens with `privacy@supertoaster.be` (address changed from photo-collage@ to privacy@ everywhere)
- ⏱️ Agent time: 5 min
- ⚠️ **Questions**:
  - ✅M97 asks for "who runs the site"; no name is in the spec or the config, so the page says "Photo Collage Maker is a free, non-commercial demo, run as a personal project." with the contact address, and no person's or company's name (Belgian law asks for the operator's name). Ok as is, or which name should it show (a fixed text in the messages, or a new setting such as `OPERATOR_NAME`)? → not applicable: the user changes the legal text themselves

### Task 53: Analytics with Umami
- Spec: M99, M100, §2 The address is the key
- ✅ `UMAMI_SCRIPT_URL` and `UMAMI_WEBSITE_ID` in `src/lib/config.ts`, empty in `.env.example`; the script tag is added only in hosted mode when both are set, read per request (inside the root layout's Suspense part), not baked in at build
- ✅ Page views of session pages sent as `/s/[session]` (Umami's before-send hook, checked against the Umami version in use, or manual page views); events: session created, photos imported (count only), Rearrange, export done, Delete now; nothing else
- ✅ Unit tests: the address rewrite on `/s/<uuid>` and `/s/<uuid>?x`; no tag in local mode or with an empty value
- **STOP**:
  - 🔲 (on the VPS, with Umami running) use the site for a session: Umami's dashboard shows `/` and `/s/[session]`, the five events, and no session ID anywhere
- ⏱️ Agent time: 5 min

### Task 54: Address never leaks
- Spec: M101, §2 The address is the key
- ✅ `Referrer-Policy: no-referrer` on every page in hosted mode (set by `src/proxy.ts` rather than `next.config` headers, which a build bakes in: the mode is read when the server runs)
- ✅ Audit the app's own logs (`console.*` in routes, actions, `src/lib/`): none prints a session ID or a full session address; fix the ones that do
- ✅ Unit test or E2E: the header is on `/`, `/s/<id>` and `/legal`
- **STOP**:
  - ✅ (E2E: e2e/hosted.spec.ts) the response of `/s/<id>` has `Referrer-Policy: no-referrer`
- ⏱️ Agent time: 5 min
- ⚠️ **Questions**:
  - 🔲 Seen while checking the header on a production build (`npm run build` + `next start`), and already so before this task: the proxy's 404 rewrite isn't applied there, so `/s/abc`, `/projects/x` (hosted) and `/legal` (local) answer HTTP 200 (the pages still show the gone / not-found content); in the dev server, where the E2E tests run, they answer 404 (M90, M91). Fix it now (a fix task), or leave it?

## Feature: Public repository

### Task 55: README
- Spec: none (the repository goes public on GitHub, also as a portfolio)
- ✅ `README.md` at the root, written for people (the docs in `docs/` are written for the agent):
  - ✅ what the app does, in 3 lines
  - ✅ how the project was made: the method (briefing → specs → tasks → cross-check → implementation with STOP checks, with Claude Code), with links to `docs/project_methodology.md`, `docs/briefing.md`, `docs/specs.md`, `docs/tasks.md`
  - ✅ the layout engine in a few lines, with a link to `docs/layout-algorithm.md`
  - ✅ tech stack and the commands to run it (`npm install`, `.env.example` → `.env`, `npm run dev`, `npm test`, `npm run e2e`)
- 🔲 Later, once the hosted mode is online:
  - 🔲 a link to the hosted version
  - 🔲 a short video or GIF of the app (import, arrange, swap, export)
- **STOP**:
  - 🔲 read the README on GitHub (or in a Markdown preview): clear for someone who has never seen the project; every link works
- ⏱️ Agent time: 1 min
