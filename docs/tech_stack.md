# Tech Stack

## Decided
- **Framework**: Next.js project in TypeScript.
- **Storage**: no database. Everything is saved as JSON files on disk, under `/projects/[projectName]/`:
  - `settings.json`, `layout.json`, `/sources/`, `/thumbnails/`, `/exports/`
  - shared presets in `/projects/presets.json`
- **Storage module**: all file access goes through one module, so it can be swapped for cloud storage later.
- **Hosting**: runs locally for now (personal use), but must stay hostable later.
- **Image processing**: [sharp](https://sharp.pixelplumbing.com/), on the server, for thumbnails (~800px long side) on import and the full-size export from the originals.
- **HEIC conversion**: [heic-convert](https://www.npmjs.com/package/heic-convert) on the server, HEIC → JPG (quality 95) on import; sharp's prebuilt binaries can't decode HEIC.
- **Layout data**: frame positions and sizes stored as fractions of the canvas (not pixels), so the same layout works for the on-screen preview and the export.
- **Layout algorithm**: our own code. The canvas is split recursively (horizontal and vertical cuts) until each photo has its own frame. No library.
- **UI components**: [shadcn/ui](https://ui.shadcn.com/) (Radix + Tailwind CSS), icons from [lucide](https://lucide.dev/). Minimalist, light theme.
- **Toasts**: [Sonner](https://sonner.emilkowal.ski/) through shadcn/ui's `sonner` component, for short one-time messages (the export toast, spec M50).
- **Translations (i18n)**: [next-intl](https://next-intl.dev/). English, French and Dutch (`/messages/en.json`, `fr.json`, `nl.json`); no locale routing: the language comes from the `locale` cookie, else `Accept-Language` (`src/i18n/`).
- **Fonts**: Geist Sans and Geist Mono.
- **Configuration**: limits such as the max number of images (100) live in a `.env` file.
- **Tests**: mostly [Vitest](https://vitest.dev/) unit tests; keep logic out of components so it can be unit tested. Most important: the layout algorithm (recursive split, local rebuild on swap, crop threshold). This is the riskiest part of the app.
- **End-to-end tests**: [Playwright](https://playwright.dev/), only for the main flows: home, import, swap, crop and export. `implement-task` also uses it to check every UI task before the STOP; only the main-flow scripts are kept in `e2e/`. Each task runs only its own E2E test; the full suite runs at the end of a feature section. A test that stays flaky is simplified or deleted.
- **Drag and drop**: [dnd-kit](https://dndkit.com/) for swapping photos in the work area and dragging thumbnails from the left pane onto it. Native HTML drag and drop is enough for dropping files onto the source pane.
- **State and undo rearrange**: [Zustand](https://zustand.docs.pmnd.rs/) for the project state, and the one-step "Undo rearrange" (spec M45, no redo).
- **Validation**: [Zod](https://zod.dev/) to check `settings.json`, `layout.json` and `presets.json` when they are read from disk.

# Skills

## Project skills (in `.claude/skills/`)
| Skill | Use |
|---|---|
| `briefing-to-specs` | Step 2 (Spec): turn `docs/briefing.md` into `docs/specs.md`, asking about open points first. |
| `specs-to-tasks` | Step 3 (Plan): turn `docs/specs.md` into `docs/tasks.md`: setup, screen scaffold, risky core, then one section per big feature. |
| `implement-task` | Build one task from `docs/tasks.md` up to its STOP: tests, type check, build, browser check, one commit, then stop. |
| `implement-tasks` | Run several tasks in a row, each in its own subagent with `implement-task`. Goes on by itself while the STOPs are checked by tests; pauses when the user has to test or answer, and at the end of each feature section. |
| `cross-check-tasks` | Step 4 (Cross-check): check that `docs/tasks.md` covers every requirement in `docs/specs.md`. Report first, fix after. |
| `codebase-design` | Vocabulary for deep modules and seams. Use when designing the storage module, the layout engine and the image processing. |
| `vercel-react-best-practices` | Performance rules for React and Next.js. Use when writing components and routes. |
| `web-design-guidelines` | Review UI code for accessibility and interface guidelines. Use once a screen is built. |

## Claude Code skills, by methodology step
See [project_methodology.md](project_methodology.md).

| Step | Skill | Why |
|---|---|---|
| 1. Analysis | `superpowers:brainstorming` | Settle the big decisions; proposals in the briefing are marked 🔲 until the user validates them (✅). |
| 2. Spec | `briefing-to-specs` | Write `docs/specs.md` from the briefing. |
| 3. Plan | `specs-to-tasks` | Turn the spec into `tasks.md`, with small tasks, each ending in a STOP. |
| 4. Cross-check | `cross-check-tasks` | Spec and tasks agree. |
| 5. Implement | `implement-task` | One task at a time; it loads the skills below as needed. |
| 5. Implement | `superpowers:test-driven-development` | Layout algorithm tests first: frame proportions, crop under ~10%, a swap only moves nearby frames. |
| 5. Implement | `superpowers:systematic-debugging` | When a layout or export result looks wrong. |
| 6. Review | `code-review`, `simplify`, `web-design-guidelines` | Check the code against the spec, clean it up, review the UI. |
| 7. Verify | `run`, `superpowers:verification-before-completion` | Start the app, import real photos, check the export size and DPI. |
| 8. Ship | `superpowers:finishing-a-development-branch` | Merge or open a PR once everything passes. |

## Project skills to consider writing later
- **sample-project**: create a project with a fixed set of test photos (landscape, portrait, square, panorama) to try out layouts quickly.
