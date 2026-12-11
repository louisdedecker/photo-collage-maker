# CLAUDE.md

This file guides Claude Code when working in this repository.

## Project docs

- What the app does: [docs/briefing.md](docs/briefing.md). Read it before making product decisions.
- How the organic layout is computed: [docs/layout-algorithm.md](docs/layout-algorithm.md).
- Tech stack and skills: [docs/tech_stack.md](docs/tech_stack.md). Follow it when setting up the project and adding dependencies: use the libraries listed under "Decided", and treat the "Suggested" ones as defaults to confirm. Don't add a library that isn't listed without asking.
- How we work: [docs/project_methodology.md](docs/project_methodology.md).

## Status

- ✅ Task 1: project set up (Next.js 16, App Router, `src/`, shadcn/ui, next-intl, Vitest, Playwright).
- ✅ Task 2: all screens with placeholder content (home `/`, project `/projects/[name]`).
- ✅ Task 3: layout tree, ratios, frames, crop % and source rectangle, seeded RNG (`src/lib/layout/`).
- ✅ Task 4: Auto-arrange core (simulated annealing); since Task 5b the slicing system in `src/lib/layout/slicing/`.
- ✅ Task 5: throwaway layout prototype at `/prototype` (dev only; in production a 404 unless `ALLOW_PROTOTYPE=true` in `.env`): `src/app/prototype/`. Rendered in the browser only (`use(browser())`): a layout system gives different layouts in Node and the browser.
- ✅ Task 5b: layout systems behind a registry (`src/lib/layout/registry.ts`): `slicing` and `pinwheel` (default, falls back to slicing). Shared search loop (`anneal.ts`) and score on frames (`score.ts`, `lines.ts`). `rebuild` is a stub until Task 6.
- ✅ Task 5c: file-name order: natural sort and the `order` option (`filename` default, `free`) for both systems; "file order" score part (`src/lib/layout/order.ts`, `score.ts`).
- ✅ Task 6: local rebuild: `swapPhotos` / `addPhotos` / `removePhoto` (`src/lib/layout/rebuild.ts`), each system's `rebuild` on regions of slicing trees (`slicing/local.ts`), pinned swaps (`pins.ts`); prototype click-to-swap, add / remove.
- ✅ Task 7: storage layer (`src/lib/storage/`): projects (list, create, rename, delete), `settings.json` / `layout.json` / `presets.json` checked with Zod, name rules.
- ✅ Task 8: home screen on real projects: list from storage, Rename and Delete dialogs (server actions in `src/app/actions/projects.ts`).
- ✅ Task 10: presets in the settings form: picker fills size, unit and DPI; save and delete (`src/lib/storage/presets.ts`, server actions in `src/app/actions/presets.ts`).
- ✅ Task 29: find and restore presets: [+] next to the preset picker opens the "Preset name" row, the picker's list ends with "Save current size as preset…" and "Restore default presets" (`restoreDefaultPresets` in `src/lib/storage/presets.ts`, where `DEFAULT_PRESETS` now lives; server action in `src/app/actions/presets.ts`).
- ✅ Task 26: look and feel: theme tokens in `src/app/globals.css` (light only): `interaction` (blue, focus / drag / crop), `warning` (amber), `destructive` (red, solid destructive buttons), `panel` (#fafafa); 14 px base. Use these tokens, not Tailwind palette colours.
- ✅ Task 22: settings in the project screen: each change saved at once (`changeSettings` in `src/lib/arrange`, server action `src/app/actions/settings.ts`), ratio check `sameRatio` (`src/lib/size`), ratio dialog [Rearrange] [Cancel] (`src/components/project/ratio-dialog.tsx`), rename moves the page.
- ✅ Task 14: Rearrange and the collage view: `src/lib/arrange/` (arrange + save on the server, action in `src/app/actions/arrange.ts`), "Arrange N photos automatically?" dialog, collage drawn from thumbnails (`collage.tsx`, image boxes from `imageBox` computed in the page), placed thumbnails greyed.
- ✅ Task 11: import on the server: `POST /api/projects/[name]/photos` (`src/app/api/`), `src/lib/import/` (names, renames, duplicates, limit), `src/lib/images/` (HEIC → JPG, thumbnails, size after EXIF orientation), photos in `layout.json`.
- ✅ Task 12: import from the browser: drop zones (left pane, big zone of an empty project), file and folder pickers, progress streamed by the import route, skipped / limit messages, "Saved" in the status bar.
- ✅ Task 13: photo counter, thumbnail grid (thumbnails from `GET /api/projects/[name]/thumbnails/[photo]`, `storage.readThumbnail`), duplicate dialog per file (Overwrite / Ignore, in the project store).
- ✅ Task 15: zoom and fit in the work area (`src/lib/zoom/` levels, `src/components/project/canvas-view.tsx`).
- ✅ Task 16: undo rearrange: `rearrangeProject` returns the layout it replaced, the project store keeps it in memory (`undoRearrange`, `clearUndo` for any other change), `undoRearrangeProject` / `restoreLayout` save it back; [Undo rearrange] and Cmd+Z (`undo-rearrange-button.tsx`).
- ✅ Task 17: remove a photo: hover highlights its frame, × with confirmation, `removeProjectPhoto` (`src/lib/arrange/`) deletes the files (`storage.deletePhoto`) and closes the gap with a local rebuild; server action in `src/app/actions/photos.ts`.
- ✅ Task 18: photos imported into an arranged project are placed by a local rebuild, an overwritten photo keeps its place (`replacePhoto`; `placeImported` in `src/lib/arrange/`, called by the import route).
- ✅ Task 19: swap photos: dnd-kit drag (mouse or keyboard) in `collage.tsx`, blue outline on the target; the store's `swap` shows the two exchanged at once (`swap-tiles.ts`) and frames glide (`animateFrames`); `swapProjectPhotos` (`src/lib/arrange/`) rebuilds and saves; server action `swapPhotos` in `src/app/actions/photos.ts`; E2E in `e2e/swap.spec.ts`.
- ✅ Task 23: low-resolution warning: effective DPI per photo (`src/lib/size/resolution.ts`), ⚠ with "Only N dpi at this size" in the collage and the thumbnail grid.
- ✅ Task 24: export on the server: `POST /api/projects/[name]/export` → `exportProject` (`src/lib/export/`) draws the frames from the originals with `renderCollage` (`src/lib/images/collage.ts`): full pixel size, JPG 95, sRGB, DPI; saved by `storage.saveExport` as `exports/exported_YYYY-MM-DD_HH-mm.jpg` (`_2`, … when the name is taken).
- ✅ Task 25: export from the browser: `ExportButton` (progress bar, "Exported …", [Download]) calls `requestExport` (`src/lib/export/request.ts`, browser-safe) through the store's `exportCollage`; download route `GET /api/projects/[name]/exports/[file]`; status bar shows `storage.lastExport` (latest file in `exports/`); E2E in `e2e/export.spec.ts`.
- ✅ Task 28: feedback round: library vs collage (an empty collage = no layout): `addToCollage` / `removeFromCollage` / Rearrange of the collage only in `src/lib/arrange/`, server actions `addToCollage` / `removeFromCollage` in `src/app/actions/photos.ts`; import asks "Arrange N…" / "Add N…" (`arrange-dialog.tsx`), [Add all photos] on the empty canvas, × on a collage photo, thumbnail selection (`selection.ts`) and drag onto the work area (`library-drag.tsx`, a dnd-kit context around the left pane and work area); Layout dropdown asks and is undoable (`settingsQuestion` in the store, `restoreLayout(…, layoutSystem)`); over-crop badge above `OVER_CROP_WARNING` (15%); export toast (Sonner `Toaster` in `src/app/layout.tsx`).
- ✅ Task 30: photo size limit: `MAX_PHOTO_MB` in `src/lib/config.ts` (default 10, 1 MB = 1,000,000 bytes); `planImport` skips bigger files as `too-big` before reading them, not counted against `MAX_PHOTOS`; `ImportResult.tooBig` → "N files skipped (over 10 MB)." in the left pane.
- ✅ Task 31: top bar summary ends with the photos in the collage ("· 12 photos used", plural in `messages/en.json` `Project.sizeSummary`), from the page's `placed` list, so it follows every add, removal and Rearrange.
- ✅ Task 32: "New collage": the home screen's [+ New collage] button and its dialog title (`messages/en.json` `Home.newProject`, `Settings.newProjectTitle`; keys unchanged).
- ✅ Task 33: app version in the footer: `.githooks/pre-commit` raises the patch number in `package.json` / `package-lock.json` at every commit (turned on by `npm install`'s `prepare`; never bump it by hand); `FooterInfo` (`src/components/footer-info.tsx`, version from `src/lib/version.ts`, server only) in the home footer bar and at the right of the project status bar (passed as its `end` slot; only the left part is the `role=status` live region, E2E locator `footer [role=status]`).
- ✅ Task 34: languages en / fr / nl: `messages/fr.json`, `nl.json` (same keys and placeholders, tested); `pickLocale` (`src/i18n/locale.ts`: `locale` cookie, else `Accept-Language`, else English) used by `src/i18n/request.ts`; the root layout renders the app inside `<Suspense>` (the language is per request) and sets `<html lang>` with an inline script + `HtmlLang`; dropdown `LanguageSelect` in the footer (`FooterInfo`), server action `chooseLocale` (`src/app/actions/locale.ts`) saves the cookie and refreshes in place; E2E in `e2e/language.spec.ts` (Playwright runs in `en-US`).
- ✅ Task 35: export size and DPI limits: `sizeProblem` (`src/lib/size/limits.ts`: DPI 72–300, 65,000 px a side, `MAX_EXPORT_MP` default 43 = 64 × 48 cm at 300 dpi); messages in the settings form (`use-size-problem-message.ts`, limit passed in `SETTINGS_CHOICES`), checked again in the server actions (`src/app/actions/size-limits.ts`; a project saved over the limits can still change name / layout / order), `exportProject` answers `too-big` (route 422), [Export] unavailable with the message as tooltip.
- ✅ Task 39: name length: `MAX_NAME_LENGTH` (100, spaces around not counted) and `isNameTooLong` in `src/lib/storage/names.ts`; rule `too-long` in `checkProjectName` and `checkPresetName` (so storage, `changeSettings` and the preset action refuse it), also checked in the browser before the call (rename dialog, settings form, preset name row); message `NameRules.too-long` / `PresetRules.too-long` with `{max}`; E2E in `e2e/home.spec.ts`.
- ✅ Task 36: photo pixel limit: `MAX_PHOTO_MP` in `src/lib/config.ts` (default 100); `importPhotos` reads width × height from each header (`readPixelCount` in `src/lib/images`, no decode, HEIC included) and `planImport` skips bigger photos as `too-many-pixels`, not counted against `MAX_PHOTOS`; `ImportResult.tooManyPixels` → "N files skipped (over 100 megapixels)."; sharp's `limitInputPixels` (`photoPixelLimit`) in `preparePhoto` and `renderCollage` as a second guard.
- ✅ Task 37: upload cap: `filterDrop` (`src/lib/import/filter.ts`, pure) leaves out unsupported files and photos over `MAX_PHOTO_MB` in the browser (`uploadDrop`'s `maxPhotoMb`, passed from the page through `ProjectStoreProvider`), `withBrowserSkips` adds them to the answer's counts; the import route answers 413 before reading the body when `Content-Length` is missing or over `uploadCap` (`MAX_PHOTOS` × `MAX_PHOTO_MB` + 10 MB) → `DropTooBig` → store `dropTooBig` → "This drop is too big. Drop fewer photos at a time."
- ✅ Task 38: one export at a time: `createSlot` / `sharedSlot` (`src/lib/queue/`, one in-memory slot per key, on `globalThis`); the export route checks `exportProblem` (404 / 409 / 422) then streams `ExportEvent`s (`src/lib/export/events.ts`, NDJSON helpers in `src/lib/ndjson.ts`): `waiting`, `started`, `result` / `error`, through `exportInTurn` (`src/lib/export/queued.ts`); `requestExport` passes on `onWaiting` / `onStarted`, the store's `exportWaiting` → "Waiting for another export…" on the bar.
- Next.js 16 has breaking changes: read `AGENTS.md` and the docs in `node_modules/next/dist/docs/` before using a framework API. `cacheComponents` is on.

## Commands

- `npm run dev`: dev server on http://localhost:3000
- `npm test`: Vitest unit tests (`src/**/*.test.ts`)
- `npm run e2e`: Playwright end-to-end tests (`e2e/`, starts its own dev server on port 3100, with projects in `.e2e-projects/` and its build in `.next-e2e/`, so it runs next to `npm run dev`; one worker, since the test files share that folder)
- `npm run typecheck`: route types + `tsc --noEmit`
- `npm run lint`: ESLint
- `npm run build`: production build

## Architecture

- `src/lib/config.ts`: settings from `.env` (`PROJECTS_DIR`, `MAX_PHOTOS`, `MAX_PHOTO_MB`, `MAX_PHOTO_MP`, `MAX_EXPORT_MP`, `ALLOW_PROTOTYPE`), with defaults. Copy `.env.example` to `.env`.
- `src/lib/storage/`: all file access, rooted at `PROJECTS_DIR`. Nothing else touches the disk. Pure parts that forms import directly: `names.ts` (project name rules), `presets.ts` (preset list operations, picker match). Server code imports `storage` from `@/lib/storage` (tests: `createStorage(tempDir)`); errors are `StorageError` (`not-found`, `invalid`, `bad-name`); create / rename return `{ ok: false, rule }` for a broken name rule. Client code needing the name rules imports `@/lib/storage/names` (no file access).
- `src/lib/layout/`: pure layout engine, no UI, no file access. Outside the engine, import only from `@/lib/layout` (`index.ts`): pick a system with `getLayoutSystem(id)` from the registry, use frames and crop helpers; never read a layout's `data`.
  - shared: `types.ts`, `random.ts`, `crop.ts`, `order.ts` (natural sort, file ranks), `score.ts` + `lines.ts` (score on frames), `anneal.ts` (search loop), `packed.ts` (frames in flat arrays for the search), `system.ts` (the interface, `rebuildInSteps`), `pins.ts` (moves that keep pinned photos in place), `rebuild.ts` (swap / add / remove / replace, dispatched on `layout.system`)
  - systems: `slicing/` (tree, frames, moves, `local.ts`: local rebuild on slicing trees in fixed rectangles), `pinwheel/` (geometry solver + five slicing blocks)
- `src/app/actions/`: server actions; thin wrappers around storage that check their input and `refresh()` the page. A rename doesn't `refresh()` (the old address is gone): the client `router.replace`s to the new one. With `cacheComponents`, the previous route stays in the DOM hidden (Activity): in E2E tests after a client navigation, use visible-only locators (`.filter({ visible: true })`). Never name a file there (or anywhere in `src/app/`) after a Next.js special file (`layout.ts`, `page.ts`, …).
- `src/lib/arrange/`: the collage on the server: reads settings and photos through storage, runs the project's layout system, saves `layout.json`; `canvasRatio(settings)`. The library is every photo in `layout.json`'s `photos`; the collage is the photos with a frame; an empty collage is no layout (`storage.writeLayout(name, null)`). Rearrange rebuilds the collage's photos only; `addToCollage` arranges anew when the collage is empty, else places with a local rebuild.
- `src/lib/zoom/`: work-area zoom levels (fit = 100%, [−] / [+] steps); pure.
- `src/lib/size/`: export size (px / cm, DPI): export pixels, unit conversion and the same-ratio check (`sameRatio`, M14b); pure, used by the settings form and `src/lib/arrange`.
- `src/lib/images/`: sharp / heic-convert, bytes in, bytes out: `preparePhoto` (HEIC → JPG q95, thumbnail ~800 px with EXIF orientation applied, real size after orientation); export later.
- `src/lib/import/`: `importPhotos(storage, project, files, { maxPhotos, maxPhotoMb, overwrite })`: plans the drop on names and sizes (`plan.ts`, pure: skip, too big, `-2` renames, duplicates, limit), prepares each photo, stores it with `storage.savePhoto`. Photos are listed with `storage.readPhotos` (sizes in `layout.json` under `photos`).
- `src/app/api/projects/[name]/photos/route.ts`: the import route (multipart `files`, `overwrite`), answers with an `ImportResult`; 413 above the upload cap. The browser side is `uploadDrop` (`src/lib/import/upload.ts`), which filters the drop first (`filter.ts`).
- `src/i18n/request.ts` + `messages/en.json`, `fr.json`, `nl.json`: every UI text goes through next-intl; a new key goes into all three files. Each page sets its translated title in `generateMetadata` (the root layout's `metadata` is static: `/_not-found` must prerender).
- `src/components/ui/`: shadcn/ui components. shadcn now ships **Base UI** primitives (not Radix): use the `render` prop instead of `asChild`. For links styled as buttons use `<Link className={buttonVariants(...)}>` (Base UI's Button forces `role="button"`).
- `src/components/home/`, `src/components/project/`, `src/components/settings/`: screen components (spec §4).

# Md files styling
- if an item has some sort of status (todo/done), use emoji's 🔲,✅
- use bullet points whenever you can
