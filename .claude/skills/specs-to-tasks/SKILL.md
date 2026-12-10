---
name: specs-to-tasks
description: Use when turning docs/specs.md into docs/tasks.md (methodology step 3, Spec Kit's plan + tasks), when the user says "write the tasks", "specs to tasks", "plan the work", "create tasks.md", or after the spec changed and the tasks must follow.
---

# Specs to tasks

Step 3 of `docs/project_methodology.md`: pick the tech, set up what's needed, cut the work into tasks → `docs/tasks.md`.

Each task is later built by `/implement-task`, one per run, and checked by `/cross-check-tasks`. Write tasks those skills can use.

## Read first, in this order

1. `CLAUDE.md`: project rules, md styling, links to the other docs.
2. `docs/project_methodology.md`: where this step sits and what comes before and after it.
3. `docs/specs.md`: the input. Read all of it. Running this skill means the user approves the spec: don't ask for an approval mark or commit. Only open questions 🔲 that block the plan: say so and ask before going on.
4. Every doc `CLAUDE.md` or the spec links to (tech stack, algorithm notes, …): for the decided tech and constraints.
5. `docs/tasks.md` if it exists: update it, don't start over. Keep task numbers and ✅ items as they are.
6. The repo itself (`ls`, `package.json`, `git log`): is there code yet?

## Clarify before writing

- Tech not decided yet (framework, libraries, hosting, accounts, keys): list the choices with a recommendation each and ask the user, in one round.
- Order or scope doubts (what's risky, what can wait): ask, don't guess.

## Order of the tasks

1. **Project setup** (only if there's no code yet):
   - create the project, install dependencies and libraries, set up TypeScript, linting, tests, `.env.example`
   - folder structure and the empty modules named in the architecture
   - STOP: the app starts, the test runner runs, the build passes
2. **Screen scaffold**:
   - every screen from the spec exists with its layout and navigation, placeholder content, no logic
   - STOP: you can click through every screen
3. **Risky core first**: the logic the whole app depends on and that could fail (an algorithm, an external API, file handling). Build it and test it on its own, before the screens use it.
4. **Big features**, one section each, roughly one screen or one user flow per feature. Inside a feature: logic first (test first), then the UI that uses it.
5. **After the line**: the Shoulds, in the spec's order.

## Write `docs/tasks.md`

Follow the md styling in `CLAUDE.md` (bullets, 🔲/✅). Shape:

```markdown
# Tasks

## Feature: <name>

### Task N: <what it does>
- Spec: M3, M4, §Screens/<screen>
- 🔲 <one thing that gets built>
- 🔲 <tests for it>
- **STOP**:
  - 🔲 <one step the user does to check it, and what they should see>
  - 🔲 <next step>
```

- Group tasks under `## Feature: …` headings, in the order above. Number tasks across the whole file (1, 2, 3, …), never per feature.
- Every task links back to the spec ids it builds (`M…`, `S…`) and the screen section.
- Every item says what gets built, not "work on X". Tests are their own items.
- Tests are mostly unit tests (Vitest), on the logic behind a feature. Add an `E2E test` item only to the task that builds a main flow (home, import, swap, crop, export): one per flow.
- A task is small enough for one run and one commit: a few items, one STOP.
- The STOP is written so the user can read it and test it by hand: open this, click that, see this. One 🔲 bullet per step.
  - `/implement-task` runs each step it can with Playwright; a step the run covers exactly turns ✅ with an `(E2E: …)` mark, and the text stays.
  - Only steps an E2E run can't cover go to the user (`/implement-task` asks them): how something looks, how it feels to use, real photos from a phone, the quality of an export.
  - Prefer steps an E2E run can check (visible text, the URL, files on disk); add a by-hand step only where a person's judgement is the point.
- Last section: **After the line** with the Shoulds.

## Rules

- Every Must has a home in a task. Every task item has a spec line behind it: nothing invented.
- Ideas outside the spec go under Later in the spec, not into tasks.
- Don't write code here. Setup commands go in the task items, not in the repo.
- Don't edit the spec from this skill, except to move answered open questions to ✅ after the user answers them.

## Finish

1. Report:
   - number of features and tasks
   - the order and why (what's risky, what comes first)
   - tech choices made and the questions still open
2. Ask the user to review and approve `docs/tasks.md`. Fix what they point out.
3. Once approved: one commit `Docs: tasks from specs`. Suggest running `/cross-check-tasks` next. Then stop.

## Red flags

| Thought | Do instead |
|---|---|
| "I'll pick this library, it's the usual one" | Ask if it's not decided in the docs. |
| "Setup is quick, I'll just run it now" | Not here: setup is Task 1, built by `/implement-task`. |
| "One big task for the whole screen" | Split: logic, then UI, each with its own STOP. |
| "The risky part can come at the end" | Risky core comes right after the scaffold. |
| "This Must doesn't fit anywhere" | Make a task for it, or report it. Never drop it. |
| "Tasks are written, I'll start Task 1" | Stop. The user approves first. |
