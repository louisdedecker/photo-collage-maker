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

- Check that the previous task is ✅, items **and** STOP steps. If not, say so and ask before going on.
- **Items from earlier tasks**: an item marked `(from Task K)` in this task's list was added by an earlier task. Build it like any other item.
- **Previous STOP steps still 🔲**: ask the user whether they tested them and they're ok (`AskUserQuestion`, naming the steps). Ask the previous task's ⚠️ questions still 🔲 at the same time (see "After the report").
  - Ok → tick it ✅ in `docs/tasks.md`.
  - Not tested → leave 🔲 and ask whether to go on anyway.
  - Not ok → fix it first (see "After the report"), then start the new task.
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
- **Mostly unit tests** (Vitest). Put logic in plain modules or hooks, not in components, so it can be unit tested. End-to-end tests only for the main flows (see Finishing, step 2).
- **Setup task** (no code yet): install only what the task lists, use the versions it names, and add an `.env.example` for any setting.
- **Tick items as you go**: an item is done when its code is written and its unit tests pass (logic), or it works when you run it (UI). Then tick it 🔲 → ✅ in `docs/tasks.md` right away, so the file shows progress while you work. Not when you start it, never before it works. STOP steps are not ticked here: only in Finishing, step 2.

## Finishing the task

1. Run and read the output of the project's checks (unit tests, type check, lint, build), as named in `CLAUDE.md`, the tech stack doc or `package.json`. For a setup task, these checks are part of what you set up.
2. Run whatever part of the STOP you can run yourself (scripts, `curl`, the app with the `run` skill). Name the parts only the user can check.
   - **Command-only STOP step** (a command and its expected result, e.g. "run `npm test`: storage tests pass"): run it yourself and read the output. It passes → tick it ✅ yourself. The user doesn't need to repeat it.
   - **A task that changes the UI is checked with Playwright before the report**, not only with unit tests: write the STOP's steps as a Playwright script, run it, take screenshots and look at them.
   - **STOP step covered by E2E**: the Playwright run does exactly what the step says (same clicks, same input) and checks exactly what it says to see (text, URL, files on disk), and it passes → tick it ✅ yourself and keep the step's text so the user can still read it, with where it was checked in front: `✅ (E2E: e2e/home.spec.ts) click …` for a kept test, `✅ (Playwright, not kept) click …` for a scratchpad script.
   - **STOP step only the user can check**: anything that needs a person's eye or hands, e.g. how a layout or crop looks, how drag and drop feels, real photos from a phone (HEIC, rotation), the quality of an exported image, or a step the E2E run can't do or can only do in part. Leave it 🔲 for the user.
   - **Main flow** (home, import, swap, crop, export): keep the script as a test in `e2e/`, so `npm run e2e` catches regressions later.
   - **Run only this task's E2E test** (`npx playwright test e2e/<file>`), not the whole suite. The full `npm run e2e` runs once, at the last task of a feature section.
   - **Anything else**: run the script from the scratchpad and throw it away; don't add it to `e2e/`.
   - **Flaky test** (e.g. dnd-kit drag, folder drop): if it can't be made stable quickly, simplify it or delete it, and check that part by hand instead. Say so in the report.
   - Playwright can't run: say so in the report, don't skip it silently.
   - **Changed code after a check passed**: run that check again before ticking it ✅.
3. Check the item ticks in `docs/tasks.md` (ticked while building): every ✅ item still works after the checks of steps 1 and 2; one that a check broke goes back to 🔲 until it's fixed. Leave unfinished ones 🔲 and say why. Command-only steps and steps covered by E2E that passed are ✅ (step 2). **Leave the other STOP steps 🔲**: only the user's test ticks them (see "After the report").
4. Update `docs/specs.md` if the task changed or answered something there (open question → ✅).
   - **Work for a later task** (e.g. a rule you added that a later screen has to show) → add a 🔲 item to that task's list in `docs/tasks.md`, after its other items: `- 🔲 <what to do> (<spec id or section>, from Task N)`. Point to the spec, don't copy the rule.
   - **Question for the user** (something only the user can decide, that doesn't block this task) → under this task's STOP, in a `⚠️ **Questions**` list, one 🔲 line per question:
     ```
     - ⚠️ **Questions**:
       - 🔲 <what you saw, and the question>
     ```
     A question that blocks this task is not written here: ask it (or report `BLOCKED`).
   - Only work and questions go into `docs/tasks.md`: plain information stays in the report and the commit message.
5. Update `CLAUDE.md` if the task changed something it describes (status, commands, architecture).
6. **Commit automatically, without asking**: one commit for the task, on the current branch, message `Task N: <what it does>`. Stage only the files this task touched (`git add <paths>`, not `git add -A`). No secrets, no `.env.local`, no user data. Don't push.
   - Checks failing: still commit the work, but say so in the message (`Task N (WIP): …`) and in the report.
   - **App version**: the git pre-commit hook (`.githooks/pre-commit`) raises the patch number in `package.json` and `package-lock.json` and stages both at every commit. Never bump the version by hand; those two files in the commit are expected.
7. Report, then **stop**:
   - what was built
   - checks run, with their result
   - the STOP steps you ran yourself, with their output (e.g. "`npm test`: 14 storage tests pass", "`e2e/home.spec.ts`: 2 passed")
   - the STOP steps left for the user to test, copied from `docs/tasks.md`; none left → say "STOP checked, nothing for you to test"
   - the ⚠️ questions for the user, copied from `docs/tasks.md`
   - the items added to later tasks
   - anything skipped or open

## After the report: STOP check with the user

The task is done only when every STOP step is ✅. ⚠️ questions are asked here too.

- **Every STOP step was command-only or covered by E2E, and passed, and no ⚠️ question**: they're already ✅ in the task commit. Skip this section: say the task is done, then stop.
- **⚠️ questions**: ask each one (`AskUserQuestion`). Write the answer on its line: `- ✅ <question> → <answer>`. An answer that asks for work → a 🔲 item in the right task (or a fix now, as in step 3 below).
- Otherwise ask only about the steps still 🔲:

1. Ask about **one step at a time**: one `AskUserQuestion` per STOP step, with the step's text ("Ok" / "Not ok" / "Not tested yet"), and wait for the answer before the next step. ⚠️ questions also one per call, after the steps.
2. **Ok** → tick that step ✅ in `docs/tasks.md`.
3. **Not ok** → ask what they see, fix it (`superpowers:systematic-debugging` if the cause isn't obvious), rerun the checks, commit `Task N: fix <what>`, then ask again about the steps that aren't ✅ yet.
4. Repeat until every step is ✅, or the user says to stop for now (the rest stays 🔲, and the next `/implement-task` asks about them first).
5. All steps ✅: commit `docs/tasks.md` as `Task N: STOP checked`. Then stop; don't start the next task.

## Running as a subagent (started by `implement-tasks`)

Same rules as above, with these changes, because nobody can answer you:

- **Never ask the user** (no `AskUserQuestion`). Anything you would ask (previous STOP steps not ✅, an open question, an unclear spec item) → stop, don't guess, and report `STATUS: BLOCKED` with the question.
- Do "Finishing the task" (steps 1 to 6), then end with the report below. **Skip "After the report"**: the orchestrator does the STOP check with the user.
- The report, in this format:

```
STATUS: DONE | NEEDS_USER | WIP | BLOCKED
Task: N: <title>
Commit: <hash> <message>   (none if BLOCKED)
Built: <one line per item>
Checks: <command: result, one per line>
STOP checked by me: <step: output, one per line, or none>
STOP for the user: <steps copied from docs/tasks.md, or none>
Questions for the user: <⚠️ questions copied from docs/tasks.md, or none>
Added to later tasks: <Task M: item, one per line, or none>
Open: <anything skipped, WIP or the blocking question, or none>
```

- `DONE`: every STOP step passed and is ✅, nothing for the user. `NEEDS_USER`: STOP steps or ⚠️ questions left for the user. `WIP`: a check failed (commit `Task N (WIP): …`). `BLOCKED`: you need an answer first.

## Red flags: stop and fix

| Thought | Do instead |
|---|---|
| "I'll start the next task, it's small" | Stop at the STOP. The user tests first. |
| "I'll tick all the items at the end" | Tick each one as soon as it works, so `docs/tasks.md` shows progress. |
| "I'm starting this item, I'll tick it now" | Tick only once it works (tests pass or it runs). |
| "I'll ask about all the STOP steps in one question" | One step per question, one after the other. |
| "Tests can come after" | Logic is test first. |
| "This rule in CLAUDE.md / the spec doesn't apply here" | It does. Ask if it really blocks you. |
| "I'll add this small extra while I'm here" | Not in the task: note it under Later in the spec. |
| "Build fails but the feature works" | Not done. Fix it or report it as open. |
| "I'll ask before committing" | Don't. Commit the task, then report. |
| "My Playwright run passed, I'll tick the STOP" | Tick only the steps it did and checked exactly (step 2), marked `(E2E: …)`. Anything it skipped or can't judge stays 🔲 for the user. |
| "The E2E covers it, I'll drop the step from tasks.md" | Keep the step's text: the user reads the STOP to know what was checked. Only the ✅ and the `(E2E: …)` mark change. |
| "The user hasn't answered about the STOP, I'll start the next task" | Ask until every step is ✅ or the user says to stop for now. |
| "Tests pass, the UI must be fine" | Run the STOP with Playwright and look at the screenshots. |
| "I'll test this rule with an E2E test" | Logic gets a unit test. E2E is for the main flows only. |
