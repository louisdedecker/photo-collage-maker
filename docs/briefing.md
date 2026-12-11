# Briefing — Photo Collage Maker



The goal of this project is to create photo collages.
 
For example, the user provides a folder of photos, or drags and drops them onto the web page. The app then creates a canvas, a photo collage: it places all the photos side by side, choosing the order that fits best, loosely following the file names (see Rearrange). The canvas layout is chosen by the app.

# tech stack
See [tech_stack.md](tech_stack.md).

# Features
- user creates new project
  - user sets project settings (see below)
- user opens existing project
- file structure
  - create distinct folder in the web app 
    - /projects/[projectNamle]
      - settings.json
      - layout.json >> position and size of each photo, stored as fractions of the canvas (not pixels), so the same layout works for the on-screen preview and the full-size export.
      - /sources/ >> All images go here (originals, untouched).
      - /thumbnails/ >> lightweight previews (~800px long side) generated on import. The browser only uses these, so 100 photos stay light.
      - /exports/ exported_[date]
- project settings
  - project name 
  - export image dimensionin pixels or cm (drop rown he selects)
  - dpi
  - Possibility to save a project settings config:
    - name / size / dpi. 
    - examples:
      - puzzle landscape: 64 x 48 cm, 300dpi, 
      - puzzle portrait 48 cm x 64 cm, 300dpi, 
  - ✅ layout system: "Pinwheel" (default) or "Slicing", see Rearrange
  - ✅ order: "By file name" (default) or "Free", see Rearrange
- extra options: none in the first version (blending moved to Future features)
- export option
  - assembles images as one, server-side, using the original files from /sources/ (not the thumbnails), at the full size and DPI from the settings
  - the export is only the collage itself: no margin, no border, edge to edge
  - format: JPG, quality 95, sRGB, DPI written into the file
  - spacing: no gap between photos, frames touch
- UI language: English, French, Dutch; the user picks one in the footer (see Technical features: i18n)
- photo formats
  - accepted: JPG, PNG, WebP, HEIC
  - HEIC is converted to JPG (quality 95) on import; the JPG is what's stored in /sources/ (sharp's standard build can't read HEIC, so use a converter such as heic-convert)
  - photos are rotated according to their EXIF orientation

- limits
  - max 100 images (in .env file)
  - audit and limit what could overload the server or the browser:
    - image total size: the exported collage has a max size in megapixels (in .env file)
    - dpi: a min and max DPI
    - other: max pixels per photo, a cap on the upload request, one export at a time, a max name length
    - also: safe file names in the addresses, a disk-space guard, a max MB per project, one import at a time, an optional password with a limit on login attempts

# UX
## home screen

## project screen
- tools pane (left)
  - change project settings
  - source pane ()
    - user can drag and drop images on that zone
    - if image already exists (by name): ask if overwrite or ignore
      - an overwritten photo that's in the collage keeps its place; if its shape changed, only the frames around it are rebuilt (like after a swap)
    - on import: the original is saved in /sources/, a thumbnail is created in /thumbnails/, and the real width/height is recorded (needed for the layout)
    - user can remove pictures from the source pane (removes the original, its thumbnail, and its place in the layout)
- work area (right of source pane)
  - shows the final collage image, centered; the background of the work area is white (this is only the screen, not part of the export)
- on start user drags a lot of images in source pane
  - app asks if user want to automatically create collage
  - if so: assemble collage
  - assemble college: that's the hard part: tha app must respect the image proportions and suggest a layout that makes this work
  - cropping rule: a little cropping is allowed
    - photos keep (close to) their own proportions, trimmed by a few percent where needed so the collage fills the canvas edge to edge (no white gaps)
    - crop position: centred by default; the user can select a photo in the work area and drag the image inside its frame to adjust the crop. The offset is saved in layout.json and used by the export.
    - the layout must look organic: no visible grid, no regular rows or columns. Photo sizes and placement follow the actual shape of each image.
    - approach: the canvas is split recursively (horizontal and vertical cuts) until each photo has its own frame; cuts are chosen so each frame is close to its photo's proportions. Frames of mixed sizes, packed edge to edge, avoiding long straight lines and 4-way crossings. No tilting or scattering. Details: [layout-algorithm.md](layout-algorithm.md)
    - ✅ layout systems: each way of laying out the photos is a separate "layout system" behind one interface, so new ones can be added later (e.g. a manual layout, see Future features)
      - Slicing layout: the recursive split above. Its first cut always runs across the whole canvas.
      - Pinwheel layout (default): the canvas is first split into five interlocking blocks (a pinwheel), each filled with a slicing layout, so no line runs across the whole canvas. When a pinwheel doesn't fit the photos, it falls back to the slicing layout.
      - the project settings pick the system; it applies at the next Rearrange
    - photo sizes: decided by the app from each photo's shape; every photo gets roughly the same area.
    - ✅ order: by default a soft preference for file-name order (natural sort, IMG_2 before IMG_10): photos tend to run from the top-left to the bottom-right, but the app breaks that order where it clearly improves fit or cropping. The "Free" order setting drops the preference. Import order doesn't matter.
    - ✅ Rearrange button (was "Auto-arrange"): the only action that rebuilds the whole layout. Otherwise the layout stays stable and only changes through the user's actions.
    - swap (drag a photo onto another): priority is keeping each photo's own proportions.
      - ✅ each photo stays where it was dropped (pinned): it takes the other photo's place, and the rebuild never moves it elsewhere. Its frame may change shape and size, its neighbours may shift.
      - the app rebuilds only the small group of frames around each swapped photo (the photo + its few nearest neighbours), flipping cut directions if needed (e.g. a landscape frame becomes a portrait frame).
      - if the result still crops a photo too much (above a threshold, ~10%), the rebuild widens to a bigger group, step by step, up to the whole layout as a last resort.
      - the rest of the collage doesn't move.
    - adding / removing photos after the layout exists: same rule as a swap (local rebuild around the affected spot, widened only if needed).
- export button
  - creates export of image (sharp, from the originals, see export option)

# Design
- look and feel: minimalist, light theme. It's a tool: the interface stays neutral and quiet, the photos are the only colourful part.
- component library: [shadcn/ui](https://ui.shadcn.com/) (Radix + Tailwind), icons from [lucide](https://lucide.dev/)
- colours
  - base: shadcn/ui "neutral" theme: white background, light grey panels (#fafafa), thin grey borders (#e5e5e5), near-black text (#0a0a0a)
  - primary buttons (Export, Arrange): near-black, white text
  - accent: blue #2563eb, used only for interaction: drag highlight on the target photo, selected photo outline, crop mode, focus rings
  - warning: amber #d97706 (low-resolution icon)
  - destructive: red #dc2626 (delete photo / project)
  - the work area background is white; the collage gets a very soft shadow so its edges are visible
- typography
  - [Geist Sans](https://vercel.com/font) (default font of new Next.js projects) for the interface
  - Geist Mono for numbers that must line up: dimensions, DPI, photo counter (42 / 100)
  - compact tool sizes: 14px base, 12px for secondary labels, 16px semibold for the project name; no large headings
- app icon
  - 🔲 replace the default Next.js icon (`src/app/favicon.ico`, shown in the browser tab) with another icon, or use no icon at all
  - the round "N" button at the bottom left is the Next.js dev indicator: dev only, never in the built app; it can be hidden with `devIndicators: false` in `next.config.ts`
- references (the feel to aim for)
  - Figma (light mode): a quiet frame of tools around a central canvas
  - Linear: dense, calm, keyboard-friendly, little colour
  - Vercel dashboard: neutral greys, thin borders, Geist typography
  - not: photo-editing apps with dark, busy interfaces (Lightroom, Photoshop)

# Technical features
- i18n: all interface text goes through translation files, never written directly in components
  - library: [next-intl](https://next-intl.dev/) (made for the Next.js App Router)
  - one file per language: /messages/en.json, fr.json, nl.json
  - numbers and units (cm, px, dpi) formatted through the i18n library too
  - the user selects the language in a footer at the bottom of every screen, next to the app version; before that, the browser's language (French or Dutch, else English)
- app version: shown in the footer (e.g. v0.1.42), from package.json; every commit raises the patch number

# UX details
- Proposals from Claude, validated by the user.

## Home screen
```
┌──────────────────────────────────────────┐
│  Photo Collage Maker      [+ New collage] │
├──────────────────────────────────────────┤
│  Summer 2026                          ⋯   │
│  Grandma 80                           ⋯   │
│  ...                                      │
└──────────────────────────────────────────┘
```
- list of the folders in /projects/, names only (no thumbnails), most recently modified first; click to open.
- "New collage" opens the settings form: name, size (px or cm), DPI, preset picker.
- per project (menu "⋯"): rename, delete (with confirmation).
- saved presets live in one shared file, /projects/presets.json, available to every project.

## Project screen
```
┌──────────────────────────────────────────────────────────────────────────┐
│ ← Projects   Summer 2026   64×48 cm · 300 dpi      ↶ ↷  [Rearrange]  [Export] │
├────────────────────┬─────────────────────────────────────────────────────┤
│ ▸ Settings         │                                                     │
│                    │     ┌───────────────────────────────────────┐       │
│ Photos  42 / 100   │     │                                       │       │
│ ┌────────────────┐ │     │                                       │       │
│ │  Drop photos   │ │     │          collage (thumbnails)         │       │
│ │     here       │ │     │                                       │       │
│ └────────────────┘ │     │                                       │       │
│ [▢][▢][▢]          │     │                                       │       │
│ [▢][▢][▢]          │     └───────────────────────────────────────┘       │
│ [▢][▢] ⚠           │                                    [−] 100% [+] [Fit]│
│   (scrolls)        │                                                     │
├────────────────────┴─────────────────────────────────────────────────────┤
│ Saved · last export: exported_2026-12-10.jpg                              │
└──────────────────────────────────────────────────────────────────────────┘
```
- top bar: back to projects, project name, size and DPI summary, undo / redo, Rearrange, Export.
- left pane (fixed width, ~320px):
  - "Settings" collapsible section: name, size (px/cm), DPI, preset picker. Changing the size or ratio asks to rearrange.
  - photo counter (42 / 100).
  - drop zone (also clickable to open a file picker; accepts a whole folder).
  - thumbnail grid of all source photos, scrollable. Photos already in the collage are greyed out, so the ones not in it stand out. Hover: × to delete, and the photo's frame is highlighted in the collage.
- work area (right): the collage drawn from thumbnails, centred, white margin around it, fit to the screen by default. Zoom controls bottom right.
- status bar: "Saved" indicator and last export file.

States:
- empty project: the work area shows a big drop zone "Drop photos or a folder here".
- import: progress bar "Importing 12 / 40…" in the left pane.
- after the first import (or when photos are added to an empty layout): dialog "Arrange 40 photos automatically?" [Arrange] [Later].
- drag a photo onto another: the target photo gets a highlighted outline; drop = swap + local rebuild (frames animate to their new positions).
- double-click a photo: crop mode. The full photo shows faded outside its frame; drag to move it; Enter or click outside to finish.
- low resolution: ⚠ icon on the photo (in the collage and the source pane), tooltip "Only 180 dpi at this size".
- export: button turns into a progress bar, then "Exported exported_2026-12-10.jpg" with [Open folder].

Behaviour:
- autosave: every change (swap, crop, settings) is saved immediately to layout.json / settings.json. No "Save" button.
- undo / redo (Cmd+Z / Shift+Cmd+Z) for swaps, crop adjustments, add/remove, rearrange.
- drag conflict: dragging a photo swaps it, but dragging inside a frame adjusts the crop. Suggestion:
  - simple drag = swap (shows a highlight on the target photo while dragging).
  - double-click a photo = crop mode: drag the image inside its frame, Enter / click outside to finish.
- import: progress indicator while originals are saved and thumbnails generated; warning when the 100-photo limit is reached (extra photos are ignored, with a message).
- source pane: thumbnails in a scrollable list; hover shows a delete (×) button; a photo in the pane highlights its place in the collage on hover.
- work area: zoom in / out and fit-to-screen, so crops can be checked in detail.
- low-resolution warning: if a photo's frame at export size needs more pixels than the original has (at the chosen DPI), mark it with a small warning icon.
- export: progress indicator, then "done" with the file name and a button to open/download it.

