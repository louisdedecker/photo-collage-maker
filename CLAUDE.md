# CLAUDE.md

This file guides Claude Code when working in this repository.

## Project docs

- What the app does: [docs/briefing.md](docs/briefing.md). Read it before making product decisions.
- How the organic layout is computed: [docs/layout-algorithm.md](docs/layout-algorithm.md).
- Tech stack and skills: [docs/tech_stack.md](docs/tech_stack.md). Follow it when setting up the project and adding dependencies: use the libraries listed under "Decided", and treat the "Suggested" ones as defaults to confirm. Don't add a library that isn't listed without asking.
- How we work: [docs/project_methodology.md](docs/project_methodology.md).

## Commands

- `npm run dev`: dev server on http://localhost:3000
- `npm test`: Vitest unit tests (`src/**/*.test.ts`)
- `npm run e2e`: Playwright end-to-end tests (`e2e/`, starts its own dev server on port 3100, with projects in `.e2e-projects/` and its build in `.next-e2e/`, so it runs next to `npm run dev`; one worker, since the test files share that folder). The hosted mode's tests (`e2e/hosted.spec.ts`, Playwright project `hosted`) run on a second dev server on port 3101 (`APP_MODE=hosted_single_session`, sessions in `.e2e-sessions/`, build in `.next-e2e-hosted/`)
- `npm run typecheck`: route types + `tsc --noEmit`
- `npm run lint`: ESLint
- `npm run build`: production build

## Architecture

- Next.js 16 has breaking changes: read `AGENTS.md` and the docs in `node_modules/next/dist/docs/` before using a framework API. `cacheComponents` is on.
- `src/lib/config.ts`: settings from `.env` (`PROJECTS_DIR`, `MAX_PHOTOS`, `MAX_PHOTO_MB`, `MAX_PHOTO_MP`, `MAX_EXPORT_MP`, `ALLOW_PROTOTYPE`, `APP_MODE`, `SESSION_HOURS`, `MAX_SESSIONS`, `CONTACT_EMAIL`, `UMAMI_SCRIPT_URL`, `UMAMI_WEBSITE_ID`, `REPOSITORY_URL`, …), with defaults. Copy `.env.example` to `.env`.
- `src/lib/sessions/`: hosted-mode sessions (M80–M86), server only, all file access through storage. A session is the project named after its ID (a v4 UUID, `isSessionId`); it is gone (`findSession` → null) once `SESSION_HOURS` after `session.json`'s `createdAt` are up, even while its folder is still there. Pass a `SessionClock` (`sessionHours`, optional `now`).
- `src/lib/storage/`: all file access, rooted at `PROJECTS_DIR`. Nothing else touches the disk. Pure parts that forms import directly: `names.ts` (project name rules), `presets.ts` (preset list operations, picker match). Server code imports `storage` from `@/lib/storage` (tests: `createStorage(tempDir)`); errors are `StorageError` (`not-found`, also for a name that isn't plain or would leave `PROJECTS_DIR` (M74), `invalid`); create / rename return `{ ok: false, rule }` for a broken name rule. Client code needing the name rules imports `@/lib/storage/names` (no file access).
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
