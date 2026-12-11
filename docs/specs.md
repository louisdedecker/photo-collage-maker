# Specs — Photo Collage Maker

Source: [briefing.md](briefing.md), plus the answers given during step 2 (marked *(answer)*). The hosted mode (M80–M101) comes from `docs_ignored/features/hosted_app_v1_briefing.md` (private notes, not in the repository).

## 1. Goal

- Turn a set of photos (a folder, or files dragged onto the page) into one photo collage that fills a canvas edge to edge.
- The app chooses the layout and the order (by default loosely following file names, M31, M59): photos sit side by side in frames of mixed sizes, close to their own proportions, with a little cropping and an organic look (no visible grid).
- The result is exported as one full-size JPG, ready for print (e.g. a 64 × 48 cm puzzle at 300 dpi).
- User: one person, using the app locally for personal projects.
- Hosted mode: the same app can also run online, open to anyone who has its address: one visitor starts a collage, uploads photos, arranges, exports the JPG and leaves; everything is deleted 4 hours later (M80–M101).

## 2. Principles

- **Layout is the app's job**: the user never places photos by hand. They choose which photos from the library go into the collage, swap photos, adjust a crop, and click Rearrange.
- **Library and collage**: the library (left pane) holds every imported photo; the collage is the user's selection from it. Importing never puts a photo in the collage without asking. *(answer)*
- **Pluggable layout systems**: each way of laying out the photos (today: Pinwheel and Slicing) is a separate layout system behind one interface. The rest of the app only sees frames, so a new system (e.g. a manual layout) can be added later without touching the collage view, crop mode or export. *(answer)*
- **Stable layout**: only Rearrange rebuilds the whole layout. Every other action changes only the area around the affected photos, and the rest of the collage doesn't move.
- **Proportions first**: each photo keeps (close to) its own proportions; cropping stays small (normally under 3%, target limit ~10%) and is centred by default.
- **Edge to edge**: the collage always fills the canvas: no white gaps, no gap between photos, no margin or border.
- **Organic look**: no regular rows or columns, no long straight lines through the collage, no points where four frames meet. No tilting or scattering.
- **Equal weight**: every photo gets roughly the same area.
- **Originals untouched**: imported photos are stored unchanged (except HEIC, converted to JPG on import). The browser only shows lightweight thumbnails; the export uses the originals.
- **Preview = export**: the layout is stored as fractions of the canvas (not pixels), so the on-screen preview and the full-size export draw exactly the same thing, crops included.
- **Files, not a database**: everything is saved as files under `/projects/`, one folder per project, plus one shared presets file. All file access goes through one storage layer, so it can move to cloud storage later.
- **Runs locally, stays hostable**: nothing may depend on the app running on the user's own machine (e.g. no "open in Finder").
- **Two app modes, one code base**: one setting in the environment configuration (`APP_MODE`) picks the mode. `local` (default, also when missing or unknown) is the app as described everywhere else in this spec. `hosted_single_session` is the hosted mode: one collage per session, sessions deleted after a few hours (M80–M101). The layout engine, import, export and the collage view are the same in both. *(answer)*
- **The address is the key** (hosted mode): a session's address can't be guessed, and anyone who has it sees its photos. It must never leak: not to other sites (no referrer), not to the analytics, not to the logs.
- **Switched off means refused** (hosted mode): a feature that is off in a mode is refused by the server, not only hidden in the interface.
- **Deleted means deleted** (hosted mode): a session's photos are kept nowhere else (no backups, no snapshots), so the deletion promise holds.
- **Autosave**: every change is saved immediately. There is no Save button.
- **Limits in configuration**: the max number of photos per project (100), the max size of one photo (10 MB), the max pixels of one photo (100 MP), the max size of the export (43 MP), the max MB per project (1,500 MB) and the min free disk (1,000 MB) are set in the environment configuration, not in the code.
- **Protected server**: nothing the user types or drops can make the server run out of memory or disk: sizes, DPI, photos, uploads, names and exports all have limits, checked on the server, never only in the browser. *(answer)*
- **Translatable interface**: English, French and Dutch; every interface text, number and unit (cm, px, dpi) goes through translation files, never written directly in the interface. *(answer)*
- **Quiet tool**: minimalist light theme, neutral greys, the photos are the only colourful part (see Design in the briefing).

## 3. Requirements

### Must

| # | Feature | Details |
|---|---|---|
| M1 | Project list | Home screen lists the project folders in `/projects/`, names only, most recently modified first. Click opens the project. |
| M2 | New project | The [+ New collage] button opens the settings form (name, size, unit, DPI, preset picker) in a dialog titled "New collage"; saving creates the project folder with `settings.json` and empty `sources/`, `thumbnails/`, `exports/`. |
| M3 | Project name rules | Name is required, unique among projects, and may not contain `/ \ : * ? " < > \|`; otherwise a message explains why. *(answer)* |
| M4 | Rename project | From the "⋯" menu; renames the project folder, same rules as M3. *(answer)* |
| M6 | Delete project | From the "⋯" menu, after a confirmation; removes the project folder. |
| M7 | Size in px or cm | Export size is set as width × height in pixels or centimetres (unit picked from a dropdown). |
| M8 | DPI | DPI is set per project. In cm, export pixels = cm ÷ 2.54 × DPI. The DPI is written into the exported file. |
| M9 | Default presets | Six presets ship by default, all at 300 dpi: "Puzzle landscape" 64 × 48 cm, "Puzzle portrait" 48 × 64 cm, "A4 landscape" 29.7 × 21 cm, "A4 portrait" 21 × 29.7 cm, "A3 landscape" 42 × 29.7 cm and "A3 portrait" 29.7 × 42 cm. A new collage starts with "A3 landscape". *(answer)* |
| M10 | Save preset | The user saves the current name / size / DPI as a preset in the shared presets file; it is then available in every project. |
| M11 | Delete preset | The user can delete a preset (default ones included). *(answer)* |
| M11b | Find and restore presets | Saving a preset is reachable from the picker itself: a [+] button next to the picker (beside the bin) and a "Save current size as preset…" item at the end of its list, also when the list is empty. The list also ends with "Restore default presets", which adds back the default presets (M9) that are missing, never duplicating one. *(answer)* |
| M12 | Apply preset | Picking a preset fills size, unit and DPI in the settings form. |
| M13 | Edit settings | The "Settings" section of the left pane edits name, size, unit, DPI and preset; changes are saved immediately. |
| M14 | Ratio change | If a layout exists and a settings change alters the canvas ratio, a dialog asks [Rearrange] [Cancel]. Rearrange keeps the change and rebuilds the whole layout (M31); Cancel reverts the change. *(answer)* |
| M14b | Same-ratio change | A size change that keeps the ratio (e.g. 64 × 48 → 32 × 24 cm), or a DPI change, keeps the layout as it is: the change is saved and the low-resolution warnings are updated. No dialog. *(answer)* |
| M15 | Import by drop | Photos can be dropped on the drop zone in the left pane (and on the big drop zone of an empty project). |
| M16 | Import by picker | Clicking the drop zone opens a file picker that accepts files or a whole folder. |
| M17 | Folder import | A dropped or picked folder imports the photos in it and in its subfolders. *(answer)* |
| M18 | Accepted formats | JPG, PNG, WebP, HEIC are imported. Other files are skipped, with a message giving the number skipped. *(answer)* |
| M18b | Photo size limit | A photo file bigger than 10 MB (configurable, `MAX_PHOTO_MB`) is skipped, with its own count in the message, e.g. "2 files skipped (over 10 MB)." It doesn't count against the photo limit (M24). *(answer)* |
| M19 | HEIC conversion | HEIC photos are converted to JPG (quality 95) on import; the JPG is what is stored. |
| M20 | EXIF orientation | Photos are shown, laid out and exported according to their EXIF orientation. |
| M21 | What import stores | For each photo: the original in `sources/`, a thumbnail (~800 px long side) in `thumbnails/`, and its real width and height (after orientation). |
| M22 | Import progress | A progress bar "Importing 12 / 40…" shows in the left pane during import. In the hosted mode, when the drop holds HEIC photos, "⚠ Import needs to convert the image format (HEIC). This may be slow." shows under it (M19). |
| M23 | Duplicate names | If a photo's stored name already exists in the project, the app asks for that file: [Overwrite] or [Ignore]. One question per duplicate file. Names are compared after HEIC conversion (`IMG_1.heic` is stored as `IMG_1.jpg`). *(answer)* |
| M23b | Same name in one drop | If two photos in one drop have the same stored name (e.g. from two subfolders, or `IMG_1.heic` next to `IMG_1.jpg`), the later one is renamed with a number, e.g. `IMG_1-2.jpg`, without asking. *(answer)* |
| M23c | Overwrite a placed photo | If an overwritten photo (M23) is in the collage, it keeps its place and its crop goes back to centred (M41). If its proportions changed, its group of frames is rebuilt locally, like after a swap: the photo stays pinned to its place, the group widens if needed and the over-crop warning applies (M36, M37, M39). Same proportions: its frame doesn't change. *(answer)* |
| M24 | Photo limit | A project holds at most 100 photos (configurable). If a drop would go over the limit, nothing from that drop is imported and a message says how many still fit, e.g. "Only 10 more photos fit (limit 100). This drop has 25." *(answer)* |
| M25 | Photo counter | The left pane shows the count against the limit, e.g. "42 / 100". |
| M26 | Source pane grid | All imported photos show as a scrollable grid of thumbnails in the left pane, sorted by file name (natural order, ascending: IMG_2 before IMG_10), whatever the import order. |
| M27 | Source hover | Hovering a thumbnail in the source pane highlights that photo's frame in the collage (if it's in it) and shows a × button. |
| M28 | Delete photo | × on a thumbnail deletes the photo from the library: it asks for a confirmation, then deletes the original and thumbnail; if the photo is in the collage, it leaves it too (local rebuild, M37). It cannot be undone. *(answer)* |
| M29 | Offer to arrange | When photos are imported while the collage is empty, a dialog asks "Arrange 40 photos automatically?" [Arrange] [Later]. [Arrange] builds a layout with the photos of this import only (M31). *(answer)* |
| M30 | Later | "Later" (M29, M38) leaves the new photos in the library only, at full colour (M60). With an empty collage the work area shows an empty canvas at the project ratio with [Add all photos] (M63). *(answer)* |
| M31 | Rearrange | The Rearrange button builds a new layout for the photos in the collage (not the whole library), choosing order and frames. Unavailable while the collage is empty. *(answer)* It replaces the current layout, swaps included. With the "By file name" order setting (M59, default), file-name order is a soft preference: photos sorted by file name (natural order, so IMG_2 comes before IMG_10) tend to run from the top-left to the bottom-right, but the layout breaks that order where it clearly improves fit or cropping (M33, M34); with "Free", order plays no part. Import order doesn't matter. Each click may give a different result. It is the only action that rebuilds the whole layout. |
| M32 | Layout fills canvas | The layout fills the canvas exactly, edge to edge, with no gap between frames and no empty space. |
| M33 | Layout proportions | Each frame is close to its photo's proportions; the cropping needed is normally under 3% and aims to stay under ~10% per photo. |
| M34 | Layout equal areas | Photos get roughly the same area: each between ⅓ and 3× its fair share of the canvas. *(answer)* |
| M35 | Layout organic | No regular rows or columns: the layout avoids points where four frames meet and long straight lines across several frames. Two cuts meeting within 0.5% of the canvas height count as a four-way point. *(answer)* |
| M36 | Swap | Dragging a photo onto another highlights the target (blue outline); dropping swaps the two photos. Each photo stays where it was dropped: it takes the other photo's place in the layout and the rebuild never moves it elsewhere, even when the group widens (M37). Its frame may change shape and size, and its neighbours may shift. Only the small group of frames around each swapped photo is rebuilt (cut directions may flip); the rest of the collage doesn't move. Frames animate to their new positions. |
| M37 | Local rebuild | After a swap, add or remove, if a photo in the rebuilt group would be cropped above ~10%, the rebuild widens step by step to a bigger group, up to the whole layout as a last resort. Swapped photos stay pinned to their new place at every step; if one would still be cropped above ~10%, it keeps its place and gets the over-crop warning (M39). |
| M38 | Add to existing layout | Photos imported while the collage has photos are not added on their own: a dialog asks "Add 3 photos to the collage?" [Add] [Later]. [Add] places them by a local rebuild (M37), not by a full rearrange. The same local rebuild places photos added from the library (M64, M65). *(answer)* |
| M39 | Over-crop warning | If a photo needs more than 15% cropping (share of its area cut off; e.g. very few photos, extreme panorama), the layout is made anyway and the photo gets a warning badge with its crop %, e.g. "Cropped 18%". Its tooltip explains: "18% of the photo is cut off to fit its frame. Rearrange or swap photos to reduce it." The badge limit is separate from the layout's ~10% target (M33, M37), which doesn't change. *(answer)* |
| M40 | Crop mode | Double-clicking a photo enters crop mode: the full photo shows faded outside its frame and can be dragged inside it. Enter or a click outside finishes. The frame is always fully covered (no gap). |
| M41 | Crop saved | The crop position is saved in the layout and used by the export. Default crop is centred. |
| M42 | Work area | Shows the collage drawn from thumbnails, centred on a white background with a white margin and a very soft shadow, fit to the screen by default. |
| M43 | Zoom | Zoom out [−], zoom level, zoom in [+] and [Fit] at the bottom right of the work area. |
| M44 | Low-resolution warning | If a photo's frame at export size needs more pixels than the original has at the chosen DPI, a ⚠ icon shows on the photo in the collage and in the source pane, with the tooltip "Only 180 dpi at this size" (actual value). |
| M45 | Undo rearrange | After Rearrange, an "Undo rearrange" button in the top bar (also Cmd+Z) restores the previous layout, one step only, no redo. It stays available until the next change to the project (swap, crop, import, adding or removing a photo, settings) or until the project is closed or reloaded. After a Rearrange from the Layout dialog (M58) it also puts the Layout setting back. Swaps, crops, imports, adds and removals have no undo. *(answer)* |
| M46 | Autosave | Every change (swap, crop, settings, import, removal, arrange) is saved immediately. The status bar shows "Saved". |
| M47 | Export | The Export button builds the collage on the server from the originals (not thumbnails), at the full pixel size and DPI from the settings. |
| M48 | Export format | JPG, quality 95, sRGB, DPI written into the file; only the collage, no margin, no border, no gap between photos. |
| M49 | Export file name | Saved in `exports/` as `exported_[date]_[time].jpg`, e.g. `exported_2026-12-10_14-32.jpg`; earlier exports are kept. *(answer)* |
| M50 | Export progress | The Export button turns into a progress bar. When the export is done, the button is back to [Export] and a toast (bottom-right, ~10 s) shows "Exported exported_2026-12-10_14-32.jpg" once, with a [Download] button that downloads the file through the browser. *(answer)* |
| M51 | Last export | The status bar shows the last export's file name. |
| M52 | Export disabled | Export is unavailable while the project has no layout. |
| M53 | UI via translations | All interface texts, numbers and units come from the translation file of the chosen language (M66): `messages/en.json`, `fr.json`, `nl.json`. *(answer)* |
| M54 | Empty home screen | With no projects, the home screen shows "No projects yet" and a [+ New collage] button. *(answer)* |
| M55 | Layout systems | Rearrange uses the project's layout system: "Pinwheel" (default) or "Slicing". Both meet M32–M35 and M39. The layout records which system made it; swaps, adds and removes (M36–M38) use that same system. *(answer)* |
| M56 | Pinwheel layout | The canvas is first split into five interlocking blocks (a pinwheel), each laid out like the slicing layout, so no straight line runs across the whole canvas. If no pinwheel fits the photos (e.g. fewer than 5 photos) or it gives a worse layout, the slicing layout is used for that arrange. *(answer)* |
| M57 | Slicing layout | The canvas is split in two again and again (side by side or stacked) until each photo has its frame. The first cut runs across the whole canvas. *(answer)* |
| M58 | Layout setting | The settings form has a "Layout" dropdown (Pinwheel / Slicing), saved in `settings.json`. In a project with a layout, changing it asks "Rearrange with Slicing now?" [Rearrange] [Cancel], like a ratio change (M14): [Rearrange] saves the setting and rebuilds the whole layout with the new system (M31, undoable, M45); [Cancel] puts the dropdown back. Without a layout (and in the new-project form): saved, no dialog. *(answer)* |
| M59 | Order setting | The settings form has an "Order" dropdown: "By file name" (default) or "Free", saved in `settings.json`. "By file name" makes file-name order a soft preference (M31); "Free" leaves the order to fit alone, for the best fit and the most variety. Changing it keeps the current layout; the new choice is used at the next Rearrange. No dialog. The strength of the preference is fixed in the app, not a setting. |
| M60 | Placed photos greyed | In the source pane, thumbnails of photos that are in the collage are greyed out (faded); photos not in the collage (e.g. after "Later", or removed from the collage) show at full colour, so the user sees at a glance which ones are missing. Hover (M27) still works on greyed thumbnails. |
| M62 | Remove from collage | Hovering a photo in the collage shows a × on it. Clicking × takes the photo out of the collage at once, no confirmation: the gap closes by a local rebuild (M37), the photo stays in the library at full colour (M60). No undo: adding it back (M64) places it again, maybe elsewhere. Removing the last photo leaves an empty collage (M63). *(answer)* |
| M63 | Add all photos | While the collage is empty and the library has photos, the work area shows an empty canvas at the project ratio with an [Add all photos] button in its middle; it builds a layout with every photo of the library, the same way as Rearrange (M31). *(answer)* |
| M64 | Add one photo | Double-clicking a thumbnail that isn't in the collage, or dragging it from the left pane onto the work area, adds that photo to the collage (M38). The photo goes where it fits best, not where it was dropped. Double-click adds only the photo clicked, even when several are selected. With an empty collage the photo starts a new layout. A thumbnail already in the collage can't be added again. *(answer)* |
| M65 | Select several photos | In the source pane, a click selects one thumbnail, Cmd-click adds or takes one out of the selection, Shift-click selects the range from the last clicked one; selected thumbnails are outlined in blue. Dragging a selected thumbnail onto the work area adds every selected photo that isn't in the collage yet (M38). Escape or a click on empty space in the pane clears the selection. *(answer)* |
| M66 | Language | A footer at the bottom of every screen has a language dropdown: "English", "Français", "Nederlands" (each name in its own language). Picking one switches every text on the screen at once, without losing the work on it, and is remembered in a cookie for the next visits. Before any pick, the browser's language decides: French or Dutch → that language, anything else → English. The page's `lang` attribute follows the language. *(answer)* |
| M67 | App version | The footer shows the app's version, e.g. "v0.1.42", read from `package.json`. Every commit raises the patch number by one (a git pre-commit hook), so the version tells which build is running. *(answer)* |
| M68 | Export size limit | The export is at most 43 megapixels (configurable, `MAX_EXPORT_MP`) and 65,000 px on each side (the JPG limit). The settings form (new project and Settings section) refuses a size above it with a message under the size, e.g. "Too big to export: 11,811 × 8,268 px (97.7 MP). Max 43 MP.", and keeps the saved value; a preset that is too big fills the form and shows the same message. The limit is the default puzzle: 64 × 48 cm at 300 dpi = 7,559 × 5,669 px (42.85 MP) fits; 100 × 70 cm at 300 dpi doesn't. *(answer)* |
| M69 | DPI range | DPI is a whole number from 72 to 300, fixed in the app. Outside the range the form shows "DPI must be between 72 and 300." and keeps the saved value. 300 dpi is the usual print value and the most a print needs. *(answer)* |
| M70 | Photo pixel limit | A photo with more than 100 megapixels (configurable, `MAX_PHOTO_MP`; width × height read from the file's header, before decoding it) is skipped, with its own count in the message, e.g. "1 file skipped (over 100 megapixels)." It doesn't count against the photo limit (M24). Protects against small files that decode to huge images. *(answer)* |
| M71 | Upload cap | The browser sends only the files that can be imported: unsupported files (M18) and files over the size limit (M18b) are counted as skipped in the browser and never uploaded. The import route refuses a request bigger than `MAX_PHOTOS` × `MAX_PHOTO_MB` plus 10 MB before reading it, and the left pane shows "This drop is too big. Drop fewer photos at a time." *(answer)* |
| M72 | One export at a time | Only one export runs at a time on the server, across all projects. A second export waits its turn: its progress bar shows "Waiting for another export…", then runs as usual (M50). *(answer)* |
| M73 | Name length | Project names (M3, M4) and preset names (M10) are at most 100 characters; a longer name is refused with "Name is too long (max 100 characters)." *(answer)* |
| M74 | Safe file names | The routes that serve or take a file (thumbnails, exports, import) accept only a plain file name: one with `/`, `\`, `..` or a leading `.` is answered "not found", as is a photo not in the project's photo list or an export not in its `exports/`. The storage layer also refuses any path that would land outside `PROJECTS_DIR`. *(answer)* |
| M75 | Disk-space guard | Import and export are refused when the disk holding `PROJECTS_DIR` has less than 1,000 MB free (configurable, `MIN_FREE_DISK_MB`): "Not enough disk space. Free some space and try again." Nothing is written. *(answer)* |
| M76 | Project storage limit | A project's photos and exports take at most 1,500 MB (configurable, `MAX_PROJECT_MB`). A drop that would go over is refused as a whole, like M24: "Only 120 MB left in this project (limit 1,500 MB). This drop is 300 MB." An export is refused once the photos and exports have reached the limit: "This project is full (limit 1,500 MB). Delete photos or old exports." The file being exported isn't counted ahead, so the last export may take the project up to one export over the limit. *(answer)* |
| M77 | One import at a time | Only one import is prepared at a time on the server, across all projects (HEIC conversion and thumbnails are CPU heavy). A second one waits: the left pane shows "Waiting for another import…", then the usual progress (M22). *(answer)* |
| M80 | App mode | `APP_MODE` in the environment configuration: `local` (default, also when missing or unknown) or `hosted_single_session`. `local` changes nothing to the app. M81–M101 apply only to `hosted_single_session`. *(answer)* |
| M81 | Start page | `/` shows the start page: the app's name, one line on what it does, "Your photos are deleted 4 hours after you start." and a [Start a collage] button. Opening the page creates nothing, so bots and link previews don't start sessions. No demo code. *(answer)* |
| M82 | Start a session | [Start a collage] creates a session with a random, unguessable ID (a UUID v4: 122 random bits) and its collage with the default settings: "A3 landscape" 42 × 29.7 cm, 300 dpi, Pinwheel, by file name (M9, M58, M59). The browser then goes to the session's address `/s/<sessionId>`. *(answer)* |
| M83 | Session cap | At most 20 sessions are alive at the same time (configurable, `MAX_SESSIONS`). Over the cap, or when the disk-space guard trips (M75), [Start a collage] creates nothing and the start page shows "The site is busy. Try again later." No limit per IP address. *(answer)* |
| M84 | Session address | `/s/<sessionId>` is the project screen of that session's collage. It can be bookmarked and opened again, in any browser or device, until the session is deleted. The address is the only key: no account, no cookie needed. |
| M85 | Link notice | The project screen shows "Anyone with this link can see your photos. Don't share it." |
| M86 | Session lifetime | A session and all its files are deleted 4 hours after it was created (configurable, `SESSION_HOURS`). The creation time is stored in the session. From that moment, every page, route and action treats the session as gone, even if its files are still on disk. *(answer)* |
| M87 | Cleanup | The server deletes the folders of expired sessions every 15 minutes, and once when it starts (sessions that expired while it was down). No cron job. |
| M88 | Time left | The top bar shows the time left, e.g. "Deleted in 3 h 20 min", after the size summary (the local mode has "← Projects" and the name instead). In the last 30 minutes it turns amber and adds "Export your collage before it's deleted." *(answer)* |
| M89 | Delete now | A [Delete now] button next to the time left asks "Delete your collage and photos now? This can't be undone." [Delete] [Cancel]. [Delete] deletes the session and all its files at once and opens the start page with "Your collage and photos were deleted." *(answer)* |
| M90 | Gone page | An address `/s/<sessionId>` whose session is expired, deleted or never existed shows "This collage doesn't exist or was deleted. Collages are deleted 4 hours after they're started." with a [Start a new collage] button (to the start page). One message for all cases (HTTP 404). *(answer)* |
| M91 | Local features off | The home screen (project list, M1, M54) and `/projects/...` answer "not found". Creating, renaming and deleting a project (M2, M4, M6) are not offered and are refused by the server. |
| M92 | Built-in presets only | The preset picker lists the default presets (M9), read-only: no [+], no bin, no "Save current size as preset…", no "Restore default presets". Saving or deleting a preset is refused by the server. No presets file is shared between sessions. |
| M93 | No project name | The Settings section has no Name field; the top bar shows no name and no "← Projects". *(answer)* |
| M94 | Latest export only | A new export replaces the session's previous one, to save disk; the status bar and the toast show it as in the local mode (M50, M51). |
| M95 | Session-scoped access | Every page, route, server action and image address takes the session from the address and works only if that session exists and isn't expired; nothing can reach a file outside that session's folder (extends M74). |
| M96 | Limits per session | The project limits apply per session: photos (M24), photo size and pixels (M18b, M70), export size and DPI (M68, M69), upload cap (M71), storage (M76). The queues (M72, M77) and the disk-space guard (M75) are shared by all sessions. |
| M97 | Legal page | `/legal`, "Legal notice and privacy", linked in the footer of every screen, translated like every text (M53). It shows the date of its last update and says: who runs the site (a personal project from Belgium) and how to contact them; free demo, as is, no guarantee; only upload photos you may use, nothing illegal, your photos stay yours and are used only for your collage (never looked at, analysed, shared or used to train AI); deleted 4 hours after you start, nothing can be recovered; anyone with the link sees the photos; no backups, keep your own copies; report illegal content by mail with the link and the reason; no liability as far as the law allows (except intentional wrongdoing or gross negligence); what is processed and why (photos and settings, server logs kept 30 days, Umami analytics without cookies or IP addresses, the language cookie), hosted by OVHcloud in France, nothing sent outside the EU; your rights (see, correct, delete, object) and a complaint to the Belgian Data Protection Authority; Belgian law applies. *(answer)* |
| M98 | Contact address | The contact address (`CONTACT_EMAIL`, e.g. the alias `privacy@supertoaster.be`) shows in the footer and on the legal page as a normal `mailto:` link. It is never written as such in the page's HTML: the browser puts it together, so spam bots that don't run scripts never see it. Empty: not shown. |
| M99 | Analytics | Self-hosted Umami, in the hosted mode only and only when its script address and site ID are set in the environment configuration. No cookies, no personal data. |
| M100 | What analytics sees | Page views of the start page, and of session pages sent as `/s/[session]`, never the real address. Events: session created, photos imported (count only), Rearrange, export done, Delete now. Never a session ID, file name, photo or anything the user typed. |
| M101 | Address never leaks | Pages tell the browser to send no referrer, so the session address never reaches another site. The app's logs never hold a session ID. |

### Should

| # | Feature | Details |
|---|---|---|
| S1 | Look and feel | Follows the briefing's Design section: neutral light theme, blue accent only for interaction, amber for warnings, red for destructive actions, Geist Sans / Geist Mono, compact sizes (14 px base). |
| S2 | Numbers in mono | Dimensions, DPI and the photo counter use the monospace font so they line up. |
| S3 | Top bar summary | The top bar shows the size and DPI summary, e.g. "64×48 cm · 300 dpi". |
| S4 | Photos used | The top bar summary ends with the number of photos in the collage, e.g. "64×48 cm · 300 dpi · 12 photos used" ("1 photo used", "0 photos used"); it follows every add, removal and Rearrange. |

## 4. Screens

### Home screen

```
┌──────────────────────────────────────────┐
│  Photo Collage Maker      [+ New collage]│
├──────────────────────────────────────────┤
│  Summer 2026                          ⋯  │
│  Grandma 80                           ⋯  │
│  ...                                     │
├──────────────────────────────────────────┤
│                     v0.1.42  [English ▾] │
└──────────────────────────────────────────┘

 no projects yet:
┌──────────────────────────────────────────┐
│  Photo Collage Maker      [+ New collage]│
├──────────────────────────────────────────┤
│                                          │
│             No projects yet              │
│             [+ New collage]              │
│                                          │
├──────────────────────────────────────────┤
│                     v0.1.42  [English ▾] │
└──────────────────────────────────────────┘
```

#### Content

- Title "Photo Collage Maker".
- List of projects (names only), most recently modified first (M1).
- A "⋯" menu on each project row.
- Footer: app version (M67) and language dropdown (M66), at the right.

#### Actions

- **[+ New collage]** (click) → opens the settings form in "new project" mode, in a dialog titled "New collage" (M2).
- **Project name** (click) → opens the project screen (M1).
- **⋯** (click) → opens the project menu:
  - **Rename** → asks for a new name, checked with the name rules; renames the project folder (M3, M4).
  - **Delete** → confirmation dialog, then the project folder is removed (M6).
- **[+ New collage]** in the empty state (click) → same as the top button (M54).
- **Language dropdown** in the footer (select) → switches the interface language and remembers it (M66).

#### States and messages

- No projects: centred "No projects yet" and [+ New collage] (M54).
- Rename errors: empty name, name already used, forbidden characters `/ \ : * ? " < > |` (M3).
- Delete confirmation: asks to confirm deleting the project and its photos (M6).

### Settings form

Used in two places: "New collage" (as a dialog) and the "Settings" section of the project screen's left pane.

```
┌───────────────────────────────────────┐
│ Name      [Summer 2026             ]  │
│ Preset    [A3 landscape ▾]     [+] [🗑]│
│ Size      [64   ] × [48   ]  [cm ▾]   │
│ DPI       [300  ]                     │
│ Layout    [Pinwheel               ▾]  │
│ Order     [By file name           ▾]  │
│                                       │
│              (new project only)       │
│                     [Cancel] [Create] │
└───────────────────────────────────────┘
```

#### Content

- Name, preset picker, width, height, unit (px / cm), DPI (M7, M8), layout system (M58), order (M59).
- The preset list holds the shared presets, starting with the six default ones: puzzle, A4 and A3, landscape and portrait, 300 dpi (M9).

#### Actions

- **Preset picker** (select) → fills size, unit and DPI from the preset (M12).
- **Delete preset** (bin button next to the picker, deletes the picked preset) → removes the preset from the shared list, default ones included (M11).
- **[+]** next to the picker, or **"Save current size as preset…"** in its list (click) → asks a name in a row under the picker, then saves the current size, unit and DPI as a new shared preset under that name (M10, M11b).
- **"Restore default presets"** in the picker's list (click) → adds back the missing default presets (M9, M11b).
- **Unit dropdown** (select) → switches the size between px and cm; the values are converted with the DPI, so the export size stays the same (M7).
- **Layout dropdown** (select) → Pinwheel or Slicing; in a project with a layout, asks "Rearrange with Slicing now?" [Rearrange] [Cancel]; otherwise saved (M58).
- **Order dropdown** (select) → By file name or Free; saved, used at the next Rearrange, the current layout stays (M59).
- **[Create]** (new project only, click) → checks the name rules, creates the project folder and opens the project screen (M2, M3).
- **[Cancel]** (new project only, click) → closes the form, nothing is created.
- **Any field** (in the project's Settings section) → saved immediately (M13, M46); a ratio change with a layout first asks [Rearrange] [Cancel] (M14).

#### States and messages

- Name errors: empty, already used, forbidden characters (M3).
- Ratio change with an existing layout: dialog [Rearrange] [Cancel] (M14).
  - **[Rearrange]** → keeps the change and rebuilds the whole layout (M31).
  - **[Cancel]** → reverts the change.
- Same-ratio size or DPI change: no dialog, layout kept, low-resolution warnings updated (M14b).
- Layout change with an existing layout: dialog "Rearrange with Slicing now?" [Rearrange] [Cancel] (M58).
  - **[Rearrange]** → saves the setting and rebuilds the whole layout with the new system (M31); [Undo rearrange] brings back both (M45).
  - **[Cancel]** → puts the dropdown back.

### Project screen

```
┌────────────────────────────────────────────────────────────────────────────────────┐
│ ← Projects  Summer 2026  64×48 cm · 300 dpi [Undo rearrange] [Rearrange] [Export] │
├────────────────────┬───────────────────────────────────────────────────────────────┤
│ ▸ Settings         │                                                               │
│                    │     ┌───────────────────────────────────────┐                 │
│ Photos  42 / 100   │     │                                       │                 │
│ ┌────────────────┐ │     │                                       │                 │
│ │  Drop photos   │ │     │          collage (thumbnails)         │                 │
│ │     here       │ │     │                                       │                 │
│ └────────────────┘ │     │                                       │                 │
│ [▢][▢][▢]          │     │                                       │                 │
│ [▢][▢][▢]          │     └───────────────────────────────────────┘                 │
│ [▢][▢] ⚠           │                                          [−] 100% [+] [Fit]   │
│   (scrolls)        │                                                               │
├────────────────────┴───────────────────────────────────────────────────────────────┤
│ Saved · last export: exported_2026-12-10_14-32.jpg              v0.1.42  [English ▾] │
└────────────────────────────────────────────────────────────────────────────────────┘
```

#### Content

- **Top bar**: ← Projects, project name, size and DPI summary with the photos used (S3, S4), [Undo rearrange] (only right after a Rearrange), [Rearrange], [Export].
- **Left pane** (fixed width, ~320 px):
  - "Settings" collapsible section: the settings form (see above).
  - Photo counter "42 / 100" (M25).
  - Drop zone "Drop photos here" (M15).
  - Thumbnail grid of all photos (the library), scrollable (M26); photos in the collage greyed out (M60); selected ones outlined in blue (M65); ⚠ on low-resolution photos (M44).
- **Work area** (right): the collage drawn from thumbnails, centred, white background, soft shadow, fit to screen (M42); with an empty collage, an empty canvas with [Add all photos] (M63). Zoom controls bottom right (M43).
- **Status bar** (the screen's footer): "Saved" indicator (M46) and the last export file name (M51) at the left; app version (M67) and language dropdown (M66) at the right.

#### Actions

- Top bar:
  - **← Projects** (click) → back to the home screen.
  - **[Undo rearrange]** (click, or Cmd+Z) → restores the layout from before the last Rearrange; one step only (M45).
  - **[Rearrange]** (click) → builds a new layout for the photos in the collage; unavailable while the collage is empty (M31).
  - **[Export]** (click) → exports the collage (M47–M50); unavailable without a layout (M52).
- Left pane:
  - **▸ Settings** (click) → opens / closes the settings section.
  - **Drop zone** (drop files or a folder) → imports the photos (M15, M17).
  - **Drop zone** (click) → opens a file or folder picker, then imports (M16).
  - **Thumbnail** (hover) → highlights the photo's frame in the collage and shows × (M27).
  - **×** on a thumbnail (click) → confirmation, then deletes the photo from the library and the collage (M28).
  - **Thumbnail** (click, Cmd-click, Shift-click) → selects one, adds or takes one out, selects a range (M65).
  - **Thumbnail** (double-click) → adds that photo to the collage, only that one (M64).
  - **Thumbnail** (drag onto the work area) → adds that photo, or the whole selection when it is selected (M64, M65).
  - **Escape** or **click on empty space** in the pane → clears the selection (M65).
- Status bar:
  - **Language dropdown** (select) → switches the interface language and remembers it; the collage, selection and open dialogs stay (M66).
- Work area:
  - **Big drop zone** (empty project; drop or click) → same as the left-pane drop zone (M15, M16).
  - **Photo** (hover) → shows × on it (M62).
  - **×** on a photo (click) → takes it out of the collage, no confirmation; it stays in the library (M62).
  - **[Add all photos]** (empty collage, click) → builds a layout with every photo of the library (M63).
  - **Photo** (drag onto another photo) → swap, with local rebuild (M36, M37).
  - **Photo** (double-click) → crop mode (M40).
  - **Photo in crop mode** (drag) → moves the photo inside its frame; the frame stays covered (M40, M41).
  - **Enter** or **click outside** (crop mode) → ends crop mode (M40).
  - **[−] / [+]** (click) → zoom out / in (M43): steps 25%, 50%, 75%, 100%, 150%, 200%, 300%, 400%, 600%, 800%; the work area scrolls when the collage is larger, the point in the middle stays in the middle.
  - **[Fit]** (click) → fits the collage to the screen (M43). The zoom level is relative to fit: fit is 100%.
- Dialogs:
  - **[Arrange]** in "Arrange 40 photos automatically?" → builds the layout with the photos of this import, the same way as Rearrange (M29, M31).
  - **[Add]** in "Add 3 photos to the collage?" → places them by a local rebuild (M38).
  - **[Later]** (either dialog) → closes the dialog, the new photos stay in the library only (M30).
  - **[Overwrite]** in the duplicate-name dialog → replaces the existing photo with the new one (M23).
  - **[Ignore]** → skips this file (M23).
  - **[Download]** in the export toast → downloads the JPG through the browser (M50).

#### States and messages

- Empty project: big drop zone "Drop photos or a folder here".
- Import: progress bar "Importing 12 / 40…" in the left pane (M22).
- Import into an empty collage: "Arrange 40 photos automatically?" [Arrange] [Later] (M29).
- Import into a collage with photos: "Add 3 photos to the collage?" [Add] [Later] (M38).
- Empty collage (after "Later", or the last photo removed): empty canvas at the project ratio with [Add all photos]; Rearrange and Export unavailable (M30, M31, M52, M63).
- Duplicate name: per file, "[name] already exists." [Overwrite] [Ignore] (M23).
- Skipped files: "3 files skipped (not a supported photo)." (M18)
- Files too big: "2 files skipped (over 10 MB)." (M18b)
- Limit reached: the drop is refused, "Only 10 more photos fit (limit 100). This drop has 25." (M24)
- Delete photo (thumbnail ×): confirmation dialog, then deletion, not undoable (M28).
- Remove from collage (× on a photo): no dialog, not undoable (M62).
- Swap drag: target photo gets a blue outline; on drop, frames animate to their new positions (M36).
- Crop mode: full photo faded outside its frame (M40).
- Low resolution: ⚠ icon, tooltip "Only 180 dpi at this size" (M44).
- Over-crop (above 15%): warning badge with the crop %, e.g. "Cropped 18%", tooltip "18% of the photo is cut off to fit its frame. Rearrange or swap photos to reduce it." (M39).
- Export: button → progress bar → back to [Export]; toast "Exported exported_2026-12-10_14-32.jpg" [Download] for ~10 s (M50).
- Saved: "Saved" in the status bar after each change (M46).

### Start page (hosted mode)

```
┌──────────────────────────────────────────┐
│  Photo Collage Maker                     │
├──────────────────────────────────────────┤
│                                          │
│   Turn your photos into one collage,     │
│   ready to print.                        │
│   Your photos are deleted 4 hours        │
│   after you start.                       │
│                                          │
│           [Start a collage]              │
│                                          │
├──────────────────────────────────────────┤
│ Legal · contact     v0.1.42  [English ▾] │
└──────────────────────────────────────────┘
```

#### Content

- Title "Photo Collage Maker", one line on what the app does, the 4-hour notice (M81).
- Footer: link to the legal page (M97), contact address (M98), app version (M67), language dropdown (M66).

#### Actions

- **[Start a collage]** (click) → creates a session and opens `/s/<sessionId>` (M82); refused when the site is full (M83).
- **Legal notice** (click) → opens `/legal` (M97).
- **Contact address** (click) → opens the mail app (M98).
- **Language dropdown** (select) → switches the interface language and remembers it (M66).

#### States and messages

- Site full or disk low: "The site is busy. Try again later." under the button (M83).
- After [Delete now]: "Your collage and photos were deleted." (M89).

### Project screen (hosted mode)

The project screen above, with these differences:

```
┌──────────────────────────────────────────────────────────────────────────────────────────────┐
│ 64×48 cm · 300 dpi · 12 photos used  Deleted in 3 h 20 min [Delete now] [Rearrange] [Export] │
├──────────────────────────────────────────────────────────────────────────────────────────────┤
│ Anyone with this link can see your photos. Don't share it.                                   │
├────────────────────┬─────────────────────────────────────────────────────────────────────────┤
│ ▾ Settings         │                                                                         │
│ Photos  42 / 100   │            (left pane and work area as in local mode)                   │
│ ...                │                                                                         │
├────────────────────┴─────────────────────────────────────────────────────────────────────────┤
│ Saved · last export: exported_…jpg   Legal notice · contact   v0.1.42  [English ▾]           │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

#### Content

- **Top bar**: no "← Projects" and no name (M93); the time left (M88) and [Delete now] (M89) come after the size summary, with some space before them; the rest as in local mode.
- **Link notice** under the top bar (M85).
- **Settings section**: open when the screen opens, so the visitor sees the size can be changed; no Name field (M93); the preset picker holds the default presets, read-only (M92).
- **Status bar**: as in local mode, plus the legal page link (M97) and the contact address (M98).

#### Actions

- **[Delete now]** (click) → confirmation dialog (M89):
  - **[Delete]** → deletes the session and its files, opens the start page with "Your collage and photos were deleted."
  - **[Cancel]** → closes the dialog.
- **Legal notice** (click) → opens `/legal` (M97).
- **Contact address** (click) → opens the mail app (M98).
- Every other action as in local mode, except the preset [+], bin, "Save current size as preset…" and "Restore default presets", which aren't there (M92).

#### States and messages

- Time left: "Deleted in 3 h 20 min"; in the last 30 minutes amber, with "Export your collage before it's deleted." (M88).
- Delete confirmation: "Delete your collage and photos now? This can't be undone." [Delete] [Cancel] (M89).
- Session expires while the page is open: the next action or reload shows the gone page (M86, M90).

### Gone page (hosted mode)

```
┌──────────────────────────────────────────┐
│  Photo Collage Maker                     │
├──────────────────────────────────────────┤
│                                          │
│   This collage doesn't exist or was      │
│   deleted. Collages are deleted 4 hours  │
│   after they're started.                 │
│                                          │
│          [Start a new collage]           │
│                                          │
├──────────────────────────────────────────┤
│ Legal · contact     v0.1.42  [English ▾] │
└──────────────────────────────────────────┘
```

#### Content

- The message (M90) and the footer of the start page.

#### Actions

- **[Start a new collage]** (click) → opens the start page (M90).
- **Legal notice**, **contact address**, **language dropdown** → as on the start page.

#### States and messages

- One message for an expired, deleted or unknown session (M90).

### Legal page (hosted mode)

```
┌──────────────────────────────────────────┐
│  Photo Collage Maker                     │
├──────────────────────────────────────────┤
│  Legal notice and privacy                │
│  Who runs this site · Free demo, as is · │
│  Your photos · Deleted after 4 hours ·   │
│  The link is the key · No backups ·      │
│  Reports · Liability · Privacy · Rights  │
├──────────────────────────────────────────┤
│ Legal · contact     v0.1.42  [English ▾] │
└──────────────────────────────────────────┘
```

#### Content

- The texts listed in M97, with the contact address (M98).

#### Actions

- **Contact address** (click) → opens the mail app (M98).
- **Language dropdown** (select) → as everywhere (M66).
- The browser's back button returns to the page before; the page has no other button.

#### States and messages

- No contact address set: the contact lines are left out (M98).

## 5. Data

All data lives under `/projects/`:

- `/projects/presets.json`: saved presets shared by all projects (name, width, height, unit, DPI). Starts with the default presets (M9).
- `/projects/[projectName]/` (folder name = project name):
  - `settings.json`: name, width, height, unit (px / cm), DPI, layout system (`pinwheel` or `slicing`; `pinwheel` when missing), order (`filename` or `free`; `filename` when missing).
  - `layout.json`: the layout system that made the layout, for each photo its frame (x, y, width, height as fractions of the canvas) and crop position (cropX, cropY, 0.5 = centred), and the system's own data (for Pinwheel and Slicing: the layout tree). Also each photo's real width and height, needed for the layout, under `photos` (by stored file name); `photos` is there from the first import, before any layout exists (Task 11). `photos` is the library; a photo is in the collage when the layout has a frame for it. *(see [layout-algorithm.md](layout-algorithm.md) §7, §9)*
  - `sources/`: the originals, untouched (HEIC stored as the converted JPG).
  - `thumbnails/`: one preview per photo, ~800 px on the long side. The browser only loads these.
  - `exports/`: `exported_[date]_[time].jpg` files.
- The layout before the last Rearrange (for Undo rearrange): in memory only, not stored.
- The chosen language: a `locale` cookie in the browser (`en`, `fr` or `nl`), not in the project files (M66).
- Hosted mode (M80): `sessions/` instead of `/projects/`:
  - `sessions/[sessionId]/`: one session's collage: `session.json` (creation time), `settings.json`, `layout.json`, `sources/`, `thumbnails/`, `exports/` (the latest export only, M94).
  - No `presets.json`: the default presets are built in (M92).
  - `sessions/` is left out of backups and snapshots (M86).
- Environment configuration for the hosted mode: `APP_MODE`, `SESSION_HOURS` (4), `MAX_SESSIONS` (20), `CONTACT_EMAIL`, the Umami script address and site ID; the limits of the local mode apply too.

## 6. Limits and edge cases

- Max 100 photos per project (configurable); a drop that would go over the limit is refused as a whole, with a message giving how many still fit.
- Duplicate name on import: asked per file, Overwrite or Ignore. Same name twice in one drop: the later one is renamed (`-2`, `-3`, …).
- Overwriting a photo that's in the collage: it keeps its place; a new shape rebuilds its group locally (M23c).
- HEIC name clash: compared on the converted `.jpg` name, same rules as any duplicate.
- Unsupported files (also inside dropped folders and subfolders): skipped, with a count.
- Counted as skipped too: hidden files (name starting with `.`, e.g. macOS `._IMG_1.jpg`) and files with a photo extension that can't be read as a JPG, PNG, WebP or HEIC (Task 11).
- Stored names are compared ignoring case (`img_1.JPG` is a duplicate of `IMG_1.jpg`): macOS and Windows folders do. A renamed photo (M23b) gets the first number free in the drop and the project (Task 11).
- Photo limit: only new photos count; duplicates of photos already in the project (ignored or overwritten) don't add to the count (Task 11).
- Drop zone (click): opens a picker for photos; a "Choose a folder" link in the zone opens a folder picker, since a browser picker takes either files or a folder, not both (M16, Task 12).
- Import progress counts the photos being written; skipped files and duplicates aren't in the total (M22, Task 12).
- Status bar: empty until the first change on the screen, then "Saving…" while it is stored and "Saved" after (M46, Task 12).
- Unknown project in the URL: the not-found page (Task 12).
- Duplicate questions (M23): asked one after another, in drop order; the files answered [Overwrite] are sent again in one request after the last answer. Closing the dialog (Escape) counts as [Ignore]. No new drop while a question is open (Task 13).
- Thumbnails are served by `GET /api/projects/<name>/thumbnails/<photo>`; an overwritten photo's thumbnail is loaded again (Task 13).
- Rearrange runs on the server and saves `layout.json`; the page then shows the new layout. [Rearrange] is unavailable while the collage is empty (Task 14, M31).
- Offer to arrange (M29): asked once the photo grid shows the new photos and no duplicate question is open; photos overwritten while there is no layout count as added. Closing the dialog (Escape) counts as [Later] (Task 14).
- Crop mode (M40): each drag is saved when the mouse button is released (M46); Enter or a click outside only ends crop mode. No swaps while a photo is in crop mode. The faded photo shows beyond the canvas edges too, up to the edges of the work area (Task 21).
- HEIC: converted to JPG on import.
- EXIF orientation: applied before width / height are recorded.
- Very few photos or extreme shapes: the layout is still made; photos cropped above 15% get a warning (M39).
- Low resolution: warning only, export still allowed.
- Ratio change with a layout: rearrange or cancel; a layout never sits on a canvas of another shape. Same-ratio size or DPI change: layout kept, warnings updated.
- No layout yet: empty canvas, Export unavailable.
- Deleting a photo from the library: confirmed, permanent, local rebuild (M28). Removing it from the collage: no confirmation, it stays in the library (M62).
- Adding photos (M64, M65) or removing one from the collage (M62) ends Undo rearrange, like any other change (M45).
- Project name: unique, non-empty, no forbidden characters. Also refused, since they break the folder layout: a name starting with `.` (counts as forbidden) and `presets.json` (counts as taken). Uniqueness ignores case and spaces around the name (Task 7).
- Preset name: non-empty and unique among the presets (case and spaces around the name ignored); a used name is refused, not overwritten (Task 10).
- Preset picker: shows the preset whose size, unit and DPI match the form, or "Choose a preset" when none does (Task 10).
- No presets left: the picker still opens and shows "Save current size as preset…" and "Restore default presets" (M11b).
- Exports never overwrite each other (time in the file name).
- Undo rearrange: one step only; a rearrange triggered by a size / ratio change (M14) can't be undone, since the old layout doesn't fit the new canvas.
- Empty collage: `layout.json` keeps the photo list and has no layout (no system, no frames); removing the last photo from the collage goes back to that (M62, M63, Task 28).
- Offer after an import (M29, M38): it counts only the photos of the import that aren't in the collage; overwritten photos in the collage keep their place (M23c) and aren't asked about. With an empty collage, [Arrange] builds a layout with those photos only (Task 28).
- Thumbnails in the left pane (M64, M65): a thumbnail in the collage can't be dragged; with the keyboard, Space picks a thumbnail up, an arrow key moves it onto the work area, Space drops it. A successful add clears the selection (Task 28).
- Undo rearrange (M45, M58): restored only while the collage holds the same photos as the layout it brings back (Task 28).
- Limits on the server (M68–M77): the server actions (settings, presets, projects) and the routes (import, export) check the same limits as the browser and refuse what's over them; the browser's checks only give the message sooner.
- A project saved before the limits (size or DPI over them): it still opens and its layout still shows; the Settings section shows the message (M68, M69) and Export is unavailable, with the message as its tooltip, until the size or DPI is changed.
- Export size (M68): counted on the export pixels (M8), so a change of unit never changes the verdict.
- Photo pixel limit (M70): checked before the photo is converted or decoded; a HEIC is checked on its own size.
- Waiting export (M72): leaving the project while it waits cancels nothing; the export still runs and lands in `exports/`.
- Project storage (M76): counted on `sources/` and `exports/`; thumbnails and the JSON files don't count. Overwritten photos (M23) count by the size difference.
- Disk and project checks (M75, M76): an import is checked on the files that will really be written, after skipped files and duplicates are left out.
- Queues (M72, M77): imports and exports have one slot each, so an import and an export can run side by side.
- Settings section (M13): a dropdown or preset is saved when picked; the name, the size pair (width and height together) and DPI when the field (or the pair) loses focus, or on Enter, so 64 × 48 → 32 × 24 is one same-ratio change. An empty or invalid size or DPI goes back to the saved value (Task 22).
- Same ratio (M14, M14b): two sizes have the same ratio when their width ÷ height differ by at most 0.5%, so the rounding of a unit switch (whole px, 0.01 cm) never asks (Task 22).
- Renaming in the Settings section moves the page to the new address; "Saved" and the open Settings section stay (Task 22).

- Hosted mode, start (M82, M83): sessions are counted as alive until their `SESSION_HOURS` are up, whether or not the cleanup has run yet.
- Hosted mode, expiry during work: an import or export already running when the session expires may finish, but its result is deleted with the session; the page then shows the gone page.
- Hosted mode, time left (M88): rounded down to the minute, updated while the page is open.
- Hosted mode, unknown address: a session ID that isn't a well-formed ID is the gone page too (M90), never an error.
- Hosted mode, settings (M91, M93): a settings change whose name isn't the session ID is refused by the server, so a session's folder can't be renamed (Task 48).
- Hosted mode, language (M66): the `locale` cookie is the only cookie; it is functional, not tracking.
- Hosted set-up (outside the app, from the briefing): Docker container as a non-root user with only `sessions/` writable, limited to 2 CPUs and 3 GB of memory; image work uses one thread per job; Caddy in front (HTTPS, request body limit, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, `frame-ancestors 'none'`) and logging no session IDs; alerts on disk, CPU and RAM; the benchmark run on the VPS before the site opens.

## 7. Open questions

- ✅ Umami's address (2026-12-11) → the Umami already running on the VPS, on its own subdomain `umami-analytics.supertoaster.be`; if the site's security headers ever restrict scripts, they must allow that address.
- ✅ Umami's own Docker limits (2026-12-11) → none.
- ✅ Hosted mode (2026-12-11) → `APP_MODE=hosted_single_session`: no demo code, a start page with [Start a collage], at most 20 sessions, deleted after 4 hours (`SESSION_HOURS`), [Delete now], one gone page, no project name, built-in presets only, latest export only, one legal and privacy page, Umami without the session ID (M80–M101).
- ✅ More protection (2026-12-11) → safe file names in routes, disk-space guard, 1,500 MB per project, one import at a time (M74–M77); the optional password and sign-in attempts were dropped from this round (see [briefing_future_features.md](briefing_future_features.md), authentication).
- ✅ Limits and protection (2026-12-11) → export max 43 MP (64 × 48 cm at 300 dpi) and 65,000 px a side, DPI 72–300, photos max 100 MP, upload cap, one export at a time, names max 100 characters, all checked on the server (M68–M73).
- ✅ Library vs collage (feedback round, 2026-12-10) → the collage is a selection from the library; imports ask before adding; × on a collage photo only removes it from the collage (M29–M31, M38, M60, M62–M65).
- ✅ Drop point when adding a photo → where it fits best; landing near the drop point is a later feature (M64).

- ✅ Two photos with the same name in one drop → the later one is renamed (M23b).
- ✅ HEIC name clash → same rules as any duplicate, on the converted name (M23, M23b).
- ✅ Overwritten photo with a new shape → keeps its place, local rebuild of its group (M23c).
- ✅ Drop over the limit → the whole drop is refused (M24).
- ✅ Same-ratio size or DPI change → layout kept, no dialog (M14b).
- ✅ Duplicate project → dropped, not in the app.
- ✅ Language selection (2026-12-11) → English, French, Dutch, picked in a footer on every screen; browser language until the user picks one; remembered in a cookie (M53, M66).
- ✅ App version (2026-12-11) → shown in the footer, patch number raised by a git pre-commit hook at every commit, manual commits included (M67).
- ✅ "New project" button (2026-12-11) → reads [+ New collage], the dialog is titled "New collage"; "Projects", "No projects yet" and the other texts stay (M2, M54).
- ✅ Home screen with no projects → "No projects yet" + [+ New project] (M54).
- ✅ Pinwheel block against the first full-canvas cut → the line is visible in the prototype: Pinwheel layout (default) with the slicing layout as fallback, and Slicing selectable per project (M55–M58, [layout-algorithm.md](layout-algorithm.md) §5, §9).
