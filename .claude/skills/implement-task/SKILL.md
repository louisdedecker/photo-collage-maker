---
name: implement-task
description: Use when building one of the numbered tasks in docs/tasks.md (methodology step 5), when the user says "implement task N", "next task", "start task N" or "build the next step", or when a task's STOP check needs to be run before moving on.
---

# Implement a task

Step 5 of `docs/project_methodology.md`: build one task from `docs/tasks.md`, end to end, ending at its **STOP**. One task per run: never start the next one on your own.

## Read first, in this order

1. `CLAUDE.md`: project rules, md styling, links to the other docs.
2. `docs/project_methodology.md`: where this step sits and what comes before and after it.
3. The task in `docs/tasks.md`: its feature section, its 🔲 items and its **STOP**. The STOP is the definition of done.
4. The spec ids and sections the task points to in `docs/specs.md` (`M…`, `S…`, screens). Read `docs/briefing.md` only for the reason behind an item.
5. Every doc `CLAUDE.md` or the task links to that touches this work (tech stack, algorithm notes, …).

## Before writing code

- Check that the previous task is ✅. If not, say so and ask before going on.
- `docs/specs.md` or `docs/tasks.md` not approved yet, or an open question 🔲 that blocks this task: say so and ask.
- List the items you'll build, in order, as todos.

## While building

Follow `CLAUDE.md` and the docs it links to. Load the skill for each kind of work before doing it:

| Work | Skill |
|---|---|
| Framework APIs (e.g. Next.js routes, server actions, caching) | the framework's docs in `node_modules/` (e.g. `node_modules/next/dist/docs/`) |
| React components | `vercel-react-best-practices` |
| Screens, forms, drag and drop, keyboard | `web-design-guidelines` (review once built) |
| Module boundaries and interfaces | `codebase-design` |
| Logic: algorithms, storage, calculations | `superpowers:test-driven-development` (test first) |
| A bug you can't explain | `superpowers:systematic-debugging`, not guesswork |

- Build only what the task lists. An idea outside it goes under **Later** in `docs/specs.md`, not into the code.
- Respect the principles in the spec and the rules in `CLAUDE.md`: they are the project's constitution.
- Check existing components and modules before writing new ones; extract on the second use.
- **Setup task** (no code yet): install only what the task lists, use the versions it names, and add an `.env.example` for any setting.

## Finishing the task

1. Run and read the output of the project's checks (tests, type check, build), as named in `CLAUDE.md`, the tech stack doc or `package.json`. For a setup task, these checks are part of what you set up.
2. Run whatever part of the STOP you can run yourself (scripts, `curl`, the app with the `run` skill). Name the parts only the user can check.
   - **A task that changes the UI is checked in a real browser before the report**, not only with tests: run the STOP's steps on screen and take screenshots.
   - Use a browser tool if the session has one (Claude in Chrome, or the desktop app's built-in browser).
   - No browser tool: install Playwright + Chromium in the **scratchpad**, never in the project or `package.json`, and drive a headless Chromium.
   - Can't do either: say so in the report and ask the user to turn on a browser tool, don't skip it silently.
3. Tick the done items 🔲 → ✅ in `docs/tasks.md`. Leave unfinished ones 🔲 and say why.
4. Update `docs/specs.md` if the task changed or answered something there (open question → ✅).
5. Update `CLAUDE.md` if the task changed something it describes (status, commands, architecture).
6. **Commit automatically, without asking**: one commit for the task, on the current branch, message `Task N: <what it does>`. Stage only the files this task touched (`git add <paths>`, not `git add -A`). No secrets, no `.env.local`, no user data. Don't push.
   - Checks failing: still commit the work, but say so in the message (`Task N (WIP): …`) and in the report.
7. Report, then **stop**:
   - what was built
   - checks run, with their result
   - the STOP steps for the user to test, copied from `docs/tasks.md`
   - anything skipped or open

## Red flags: stop and fix

| Thought | Do instead |
|---|---|
| "I'll start the next task, it's small" | Stop at the STOP. The user tests first. |
| "Tests can come after" | Logic is test first. |
| "This rule in CLAUDE.md / the spec doesn't apply here" | It does. Ask if it really blocks you. |
| "I'll add this small extra while I'm here" | Not in the task: note it under Later in the spec. |
| "Build fails but the feature works" | Not done. Fix it or report it as open. |
| "I'll ask before committing" | Don't. Commit the task, then report. |
| "Tests pass, the UI must be fine" | Open it in a browser and look. |
