---
name: implement-tasks
description: Use when building several tasks from docs/tasks.md in a row (methodology step 5), when the user says "implement tasks", "run the tasks", "implement tasks N to M", "do the next tasks" or "build the rest of this feature". Runs each task in its own subagent with implement-task, one after another.
---

# Implement several tasks in a row

Step 5 of `docs/project_methodology.md`, for more than one task. This session is the **orchestrator**: it never builds anything itself. Each task runs in its own subagent with the `implement-task` skill, so every task gets a fresh context and this session only keeps the reports.

One task at a time: wait for a subagent to finish before starting the next one. Never run two in parallel, they share `docs/tasks.md` and git.

## Read first

1. `CLAUDE.md` and `docs/project_methodology.md`.
2. `.claude/skills/implement-task/SKILL.md`: the rules every subagent follows. Don't repeat them here, don't override them.
3. `docs/tasks.md`: only to find the tasks, their feature sections and their STOP steps. Don't read the spec or the code: that's the subagent's job.

## Before the first task

- **Scope**: what the user asked for ("tasks 6 to 9", "the rest of this feature", "until something needs me"). Nothing said → run until the first pause (see "Decide after each task").
- **When to test the STOPs**: the user already said ("STOPs at the end", "don't pause for stops", "pause at each stop") → do that. Not said → ask once, before the first task (`AskUserQuestion`):
  - "Pause at each STOP (Recommended)": test each task before the next one builds on it.
  - "All STOPs at the end": hand-test STOP steps are collected and asked at the end of the run (see "STOPs at the end mode").
- **Clean start**: `git status` shows no uncommitted changes. Something there (e.g. another session working) → say so and ask before starting.
- **Previous task**: its STOP steps still 🔲 → ask the user about them first, as in `implement-task` ("Before writing code"), in this session.
- List the tasks you plan to run as todos.

## For each task

### 1. Start the subagent

Start one subagent (`Agent` tool, general-purpose) with this prompt, filled in:

> Implement **Task N** from `docs/tasks.md`, following the project skill `implement-task` (`.claude/skills/implement-task/SKILL.md`). You run as a subagent of `implement-tasks`: follow its section "Running as a subagent". Finish with the report in the format that section gives.

Give it nothing else from this session: the skill and the docs are its brief. One exception, in "STOPs at the end" mode only, add:

> The user chose to test all STOP steps at the end of this run. STOP steps of earlier tasks that are still 🔲 are not a reason to block: note them under "Open" and go on.

### 2. Check the report, don't just trust it

- `git log -1` shows a commit `Task N: …` (or `Task N (WIP): …`).
- `package.json` / `package-lock.json` in that commit (and in the `agent time` and `STOP checked` commits) are expected: the pre-commit hook raises the version at every commit. Never bump it by hand.
- `git status` is clean.
- The task's items in `docs/tasks.md` are ✅, and the STOP steps the subagent says it ran are ✅.
- Items under "Added to later tasks" are in those tasks' lists, marked `(from Task N)`; items `(from Task K)` in this task's list are ✅ like the others. Questions under "Questions for the user" are in the task's `⚠️ **Questions**` list. Missing → treat it as a mismatch.

Something doesn't match → treat it as a pause and tell the user what's off.

### 2b. Record the agent's time

- Take the subagent's duration from its completion notification (`duration_ms`), rounded to whole minutes.
- In `docs/tasks.md`, add a line right after the task's STOP steps: `- ⏱️ Agent time: 6 min`.
- A fix subagent for the same task → add its time to the same line: `- ⏱️ Agent time: 6 min (+ 3 min fix)`.
- Commit it on its own: `Task N: agent time`.

### 3. Decide after each task

| Report | What to do |
|---|---|
| `STATUS: DONE`, "nothing for you to test", not the last task of its feature section, still in scope | Go on: start the next task. Say one line about it ("Task 6 done, STOP checked by tests. Starting Task 7."). |
| `STATUS: NEEDS_USER` (STOP steps to test by hand) | **Pause**: run the STOP check below. |
| `STATUS: WIP` (a check failed) | **Pause**: show what failed, ask whether to fix it now (a fix subagent) or stop. |
| `STATUS: BLOCKED` (open question, unclear spec, previous step not ok) | **Pause**: ask the user the subagent's question. With the answer, start a new subagent for the same task, and put the answer in its prompt. |
| Last task of a feature section | **Pause** even if everything passed: the user looks at the whole feature. |
| Scope reached, or no 🔲 task left | **Stop**: final report. |

### STOPs at the end mode

Only when the user chose it (see "Before the first task"). Changes to the table above:

- `NEEDS_USER` → no pause: add the task's STOP steps and ⚠️ questions to a list, say one line ("Task 8 done, 4 STOP steps and 1 question kept for the end. Starting Task 9."), go on.
- Last task of a feature section → no pause.
- `WIP` and `BLOCKED` → still pause: a failed check or an open question can't wait.
- Scope reached, or no 🔲 task left → run the STOP check (step 4) for every collected task, oldest first, one step at a time as in step 4. Fixes and `Task N: STOP checked` commits as in step 4. A fix for an early task may touch later tasks' code: the fix subagent reruns all checks.

### 4. STOP check (in this session)

The subagent can't ask the user anything, so this session does `implement-task`'s "After the report" with the user:

1. Show the steps left for the user, copied from the report.
2. Ask about **one step at a time**: one `AskUserQuestion` per STOP step, with the step's text ("Ok" / "Not ok" / "Not tested yet"), and wait for the answer before the next. Then the task's ⚠️ questions, also one per call. Write each answer on its line in `docs/tasks.md` (`- ✅ <question> → <answer>`); an answer that asks for work → a 🔲 item in the right task (or a fix subagent, as in 4).
3. **Ok** → tick those steps ✅ in `docs/tasks.md`, commit `Task N: STOP checked`, go on with the next task (if in scope).
4. **Not ok** → ask what they see, then start a **fix subagent**: "Task N: the user reports <what they see> on STOP step <step>. Fix it following `implement-task` (`superpowers:systematic-debugging` if the cause isn't obvious), rerun the checks, commit `Task N: fix <what>`, report as in 'Running as a subagent'." Then ask again.
5. **Not tested yet** → stop here. The next run asks about them first.

## Final report

- tasks done, one line each, with their commit
- STOP steps the subagents checked themselves
- STOP steps still 🔲 for the user, per task
- ⚠️ questions still 🔲 for the user, per task
- anything WIP, blocked or skipped
- the next task to run

## Red flags: stop and fix

| Thought | Do instead |
|---|---|
| "This task is small, I'll build it here" | Never build in this session. Start a subagent. |
| "I'll start two subagents to go faster" | One at a time. They share `tasks.md` and git. |
| "The report says done, next one" | Check the commit, `git status` and the ✅ first. |
| "The subagent has a question, I'll guess the answer" | Ask the user. |
| "The user didn't answer the STOP question, I'll go on" | Pause until they answer or say to stop. |
| "I'll pass my notes and context to the subagent" | Only the prompt above (plus the user's answer or bug report). The skill is its brief. |
| "Feature section done, everything passed, keep going" | Pause: the user looks at the feature first (unless the user chose STOPs at the end). |
| "Collecting STOPs saves time, I'll do it by default" | Only when the user chose it for this run; not said → ask. |
