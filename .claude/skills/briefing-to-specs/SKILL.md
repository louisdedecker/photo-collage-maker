---
name: briefing-to-specs
description: Use when turning docs/briefing.md into docs/specs.md (methodology step 2, Spec Kit's specify + clarify), when the user says "write the spec", "briefing to specs", "create specs.md", or after the briefing changed and the spec must follow.
---

# Briefing to specs

Step 2 of `docs/project_methodology.md`: decide what the product does, review it, approve it → `docs/specs.md`.

The spec says **what** the app does and **why**, not how it is built: no file names in code, no libraries, no task list (that's step 3).

## Read first, in this order

1. `CLAUDE.md`: project rules, md styling, links to the other docs.
2. `docs/project_methodology.md`: where this step sits and what comes after it.
3. `docs/briefing.md`: the input. Read all of it.
4. Every doc the briefing or `CLAUDE.md` links to (e.g. tech stack, algorithm notes): only for constraints the spec must respect.
5. `docs/specs.md` if it exists: update it, don't start over. Keep ids that already exist.

## Clarify before writing

- List what the briefing leaves open or contradicts: missing behaviour, empty states, error cases, limits, items marked "to validate" or "suggestion".
- Ask the user, in one round, a few questions at a time (`AskUserQuestion` when available), with a recommended answer for each.
- What the user doesn't settle goes to **Open questions** in the spec. Never decide it silently.
- Items under "Future features" (or similar) in the briefing stay out of the Musts and Shoulds: list them under **Later**.

## Write `docs/specs.md`

Follow the md styling in `CLAUDE.md` (bullets, 🔲/✅ for statuses). Sections, in this order:

1. **Goal**: what the app is for and who uses it, in a few bullets.
2. **Principles**: the rules every feature must follow, from the briefing, `CLAUDE.md` and the linked docs (e.g. the tech stack). Include the rules hidden in details, such as how data is stored or which files a feature may use: later steps only see what's listed here.
3. **Requirements**:
   - Must table: `| # | Feature | Details |`, ids `M1`, `M2`, …
   - Should table: same shape, ids `S1`, `S2`, …
   - Each row is testable: someone can say "done" or "not done".
4. **Screens**: one section per screen: what's on it, what each action does, texts, empty states, error messages, loading states.
5. **Data**: what is stored and where, at the level of the briefing (folders, files, what each holds).
6. **Limits and edge cases**: sizes, counts, duplicates, failures.
7. **Open questions**: one bullet each, with 🔲 until answered.
8. **Later**: features left out of this version, one line each.

## Rules

- Everything in the spec traces back to the briefing or to an answer from the user. Nothing invented.
- Briefing wording that is unclear: rewrite it clearly, keep the meaning.
- One requirement per row. A long briefing bullet becomes several rows.
- The briefing stays as it is: don't edit it from this skill.

## Finish

1. Report:
   - number of Musts, Shoulds, open questions
   - what you changed from the briefing's wording and why
   - the open questions that block step 3
2. Ask the user to review and approve the spec. Fix what they point out.
3. Once approved: one commit `Docs: specs from briefing`. Then stop: step 3 (Plan) is a separate run.

## Red flags

| Thought | Do instead |
|---|---|
| "The briefing doesn't say, I'll pick something sensible" | Ask, or put it under Open questions. |
| "I'll mention the library / file structure in code" | Not here: that's step 3. |
| "This future feature is easy, I'll add it as a Should" | It goes under Later. |
| "I'll fix the briefing while I'm at it" | Leave the briefing alone; note the difference in the report. |
| "Spec is written, I'll start the tasks" | Stop. The user approves first. |
