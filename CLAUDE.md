# CLAUDE.md

This file guides Claude Code when working in this repository.

## Project docs

- What the app does: [docs/briefing.md](docs/briefing.md). Read it before making product decisions.
- How the organic layout is computed: [docs/layout-algorithm.md](docs/layout-algorithm.md).
- Tech stack and skills: [docs/tech_stack.md](docs/tech_stack.md). Follow it when setting up the project and adding dependencies: use the libraries listed under "Decided", and treat the "Suggested" ones as defaults to confirm. Don't add a library that isn't listed without asking.
- How we work: [docs/project_methodology.md](docs/project_methodology.md).

## Status

- ✅ Task 1: project set up (Next.js 16, App Router, `src/`, shadcn/ui, next-intl, Vitest, Playwright).
- ✅ Task 2: all screens with placeholder content (home `/`, empty state `/?empty`, project `/projects/[name]`).
- ✅ Task 3: layout tree, ratios, frames, crop % and source rectangle, seeded RNG (`src/lib/layout/`).
- ✅ Task 4: Auto-arrange core, `arrange(photos, canvasRatio, seed, weights?)` in `src/lib/layout/arrange.ts` (simulated annealing, score in `score.ts`, moves in `search.ts`).
- ✅ Task 5: throwaway layout prototype at `/prototype` (dev only, 404 in production): `src/app/prototype/`. Rendered in the browser only (`use(browser())`): `arrange` gives different layouts in Node and the browser.
- Next.js 16 has breaking changes: read `AGENTS.md` and the docs in `node_modules/next/dist/docs/` before using a framework API. `cacheComponents` is on.

## Commands

- `npm run dev`: dev server on http://localhost:3000
- `npm test`: Vitest unit tests (`src/**/*.test.ts`)
- `npm run e2e`: Playwright end-to-end tests (`e2e/`, starts its own dev server on port 3100)
- `npm run typecheck`: route types + `tsc --noEmit`
- `npm run lint`: ESLint
- `npm run build`: production build

## Architecture

- `src/lib/config.ts`: settings from `.env` (`PROJECTS_DIR`, `MAX_PHOTOS`), with defaults. Copy `.env.example` to `.env`.
- `src/lib/storage/`: all file access, rooted at `PROJECTS_DIR`. Nothing else touches the disk.
- `src/lib/layout/`: pure layout engine, no UI, no file access.
- `src/lib/images/`: sharp / heic-convert (thumbnails, HEIC, export).
- `src/i18n/request.ts` + `messages/en.json`: every UI text goes through next-intl.
- `src/components/ui/`: shadcn/ui components. shadcn now ships **Base UI** primitives (not Radix): use the `render` prop instead of `asChild`. For links styled as buttons use `<Link className={buttonVariants(...)}>` (Base UI's Button forces `role="button"`).
- `src/components/home/`, `src/components/project/`, `src/components/settings/`: screen components (spec §4).

# Md files styling
- if an item has some sort of status (todo/done), use emoji's 🔲,✅
- use bullet points whenever you can
