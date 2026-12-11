# Project methodology

We follow the order of [GitHub Spec Kit](https://github.com/github/spec-kit)'s spec-driven development, without its CLI or file layout. Each step produces a written output that feeds the next one.

## Where the files are

- All project docs live in `./docs`:
  - `docs/briefing.md`: the input, what the app should do.
  - `docs/specs.md`: output of step 2.
  - `docs/tasks.md`: output of step 3.
  - other docs the briefing or `CLAUDE.md` link to (tech stack, algorithm notes, …).
- Project rules live in `./CLAUDE.md`; project skills in `./.claude/skills/`.

## Validation marks in the briefing

- Every proposal in `docs/briefing.md` that the user hasn't decided yet is marked 🔲 (not validated).
- Once the user validates it, it becomes ✅ (validated).
- Items the user wrote themselves need no mark: they are decided.
- Never write "to validate", "suggestion" or "proposed" as a status: use the marks.
- Step 2 (Spec) stops on every 🔲 item and asks the user to validate it, change it or drop it before writing the spec.

## Steps

1. **Analysis** (Spec Kit's `constitution`): understand the problem and make the big decisions.
2. **Spec** (`specify` + `clarify`): decide what the product does, review it, approve it → `docs/specs.md` (skill: `/briefing-to-specs`).
3. **Plan** (`plan` + `tasks`): pick the tech, set up accounts and keys, cut the work into tasks → `docs/tasks.md` (skill: `/specs-to-tasks`).
4. **Cross-check** (`analyze`): check that the spec and the tasks agree (skill: `/cross-check-tasks`).
5. **Implement**: build it, one task at a time (skill: `/implement-task`, or `/implement-tasks` for several in a row, each in its own subagent). The risky parts come first.
6. **Review**: check the code against the spec.
7. **Verify**: check that everything really works.
8. **Ship**: release it to its users.

The principles in the spec and the rules in `CLAUDE.md` take the place of Spec Kit's constitution.

## Skills

Each step skill reads `CLAUDE.md` and this file first, does its step, asks for approval, makes one commit, then stops. Exception: `/implement-task` commits automatically when the task is done, without asking; the user tests at the STOP afterwards, but only the STOP steps an E2E test can't cover (the others are ticked ✅ with an `(E2E: …)` mark).

- **App version**: a git pre-commit hook (`.githooks/pre-commit`, turned on by `npm install`) raises the patch number in `package.json` and `package-lock.json` at every commit, manual ones included, and stages both. Never bump the version by hand; those two files in each commit are expected.

### Step skills (in `./.claude/skills/`)

| Step | Skill | Reads | Writes |
|---|---|---|---|
| 2. Spec | `/briefing-to-specs` | `docs/briefing.md` | `docs/specs.md` |
| 3. Plan | `/specs-to-tasks` | `docs/specs.md` | `docs/tasks.md` |
| 4. Cross-check | `/cross-check-tasks` | `docs/specs.md`, `docs/tasks.md` | a report, then the fixes the user picks |
| 5. Implement | `/implement-task` | one task in `docs/tasks.md` | the code, ✅ in `docs/tasks.md`, one commit |
| 5. Implement (several) | `/implement-tasks` | the next tasks in `docs/tasks.md` | one subagent and one commit per task; pauses when the user has to test or answer |

### Helper skills (in `./.claude/skills/`, loaded by `/implement-task`)

- `codebase-design`: designing modules and their interfaces.
- `vercel-react-best-practices`: performance rules for React and Next.js code.
- `web-design-guidelines`: review of UI code (accessibility, interface rules).

### Built-in skills for the other steps

- 1. Analysis: `superpowers:brainstorming`.
- 5. Implement: `superpowers:test-driven-development`, `superpowers:systematic-debugging`.
- 6. Review: `/code-review`, `/simplify`, `web-design-guidelines`.
- 7. Verify: `run`, `superpowers:verification-before-completion`.
- 8. Ship: `superpowers:finishing-a-development-branch`.
