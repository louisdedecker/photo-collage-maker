# Photo Collage Maker

Drop a folder of photos and get one collage that fills the canvas edge to edge, ready to print (for example a 64 × 48 cm puzzle at 300 dpi).
The app picks the layout: frames of mixed sizes, each close to its photo's own proportions, with very little cropping and no visible grid.
You choose the photos, swap them, click Rearrange, and export one full-size JPG made from the originals.

**Try it live: [photo-collage-maker.supertoaster.be](https://photo-collage-maker.supertoaster.be)** (your collage and photos are deleted a few hours after you start).

![Photo Collage Maker: settings and photos on the left, the collage on the right](docs/design/screenshot.jpg)

## How it was made

The app was built with [Claude Code](https://claude.com/claude-code), following a spec-driven method inspired by [GitHub Spec Kit](https://github.com/github/spec-kit). Each step writes a document that feeds the next one:

- **Briefing**: what the app should do, in my own words: [docs/briefing.md](docs/briefing.md)
- **Specs**: the briefing turned into numbered requirements (`M…` must, `S…` should), screens and principles, with every open question answered: [docs/specs.md](docs/specs.md)
- **Tasks**: the specs cut into small tasks, the riskiest part (the layout engine) first; each task ends with a **STOP**, the checks that say it's done: [docs/tasks.md](docs/tasks.md)
- **Cross-check**: every requirement in the specs is covered by a task, and every task points back to the specs
- **Implementation**: one task at a time: tests first for the logic, type check, lint, build, a Playwright run of the STOP, one commit; then I test the STOP steps that need a person's eye before the next task starts

The method is described in [docs/project_methodology.md](docs/project_methodology.md). The skills that run each step are in [.claude/skills/](.claude/skills/), and the project rules Claude Code follows are in [CLAUDE.md](CLAUDE.md).

## The layout engine

For the layout, a photo is just one number, its ratio (width ÷ height). Two blocks glued side by side or stacked give a new block with an exact ratio, so a whole collage is a tree of such glue steps.

- The engine looks for a tree whose ratio is (almost) the canvas ratio, so every photo fits with almost no cropping.
- The search is simulated annealing: small random changes (flip a branch, swap two photos, move a photo), scored on fit, equal areas, no grid-like crossings or long straight seams, and loosely the file-name order.
- The default **Pinwheel** layout interlocks five blocks so that no straight line crosses the whole canvas.
- Swapping, adding or removing a photo rebuilds only the smallest part of the tree around it; the rest of the collage stays put.

The full story, with diagrams and measurements: [docs/layout-algorithm.md](docs/layout-algorithm.md). The code is in [src/lib/layout/](src/lib/layout/): pure TypeScript, no UI, no library.

## Tech stack

- [Next.js](https://nextjs.org/) 16 (App Router) and React, in TypeScript
- [sharp](https://sharp.pixelplumbing.com/) for thumbnails and the full-size export, [heic-convert](https://www.npmjs.com/package/heic-convert) for HEIC photos
- [shadcn/ui](https://ui.shadcn.com/) and Tailwind CSS, [dnd-kit](https://dndkit.com/) for drag and drop, [Zustand](https://zustand.docs.pmnd.rs/) for state
- [next-intl](https://next-intl.dev/) for English, French and Dutch
- [Zod](https://zod.dev/) to check the JSON files; no database: each project is a folder with JSON files and photos
- [Vitest](https://vitest.dev/) unit tests and [Playwright](https://playwright.dev/) end-to-end tests

More in [docs/tech_stack.md](docs/tech_stack.md).

## Run it

You need [Node.js](https://nodejs.org/) 20.9 or later.

```bash
npm install
cp .env.example .env      # settings and limits, each explained in the file
npm run dev               # http://localhost:3000
```

Projects are saved under `./projects/` (`PROJECTS_DIR` in `.env`).

Checks:

```bash
npm test                  # Vitest unit tests
npx playwright install    # once, before the first end-to-end run
npm run e2e               # Playwright end-to-end tests (starts its own server on port 3100)
npm run typecheck
npm run lint
npm run build
```

The app also has a hosted mode (`APP_MODE=hosted_single_session` in `.env`): one collage per visitor, deleted a few hours after it was started.

## License

[MIT](LICENSE)
