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

## Validate 🔲 items first (stop here)

- List every 🔲 item in the briefing (see "Validation marks" in `docs/project_methodology.md`).
- **Stop and ask the user** about each one, a few at a time (`AskUserQuestion` when available): validate, change, or drop. Don't write the spec before this is done.
- Record the answers in the briefing, and only the marks:
  - validated → ✅
  - changed → rewrite the item as the user said, ✅
  - dropped → remove the item
- An item the user wants to leave open stays 🔲 and goes to **Open questions** in the spec.

## Clarify before writing

- List what the briefing leaves open or contradicts: missing behaviour, empty states, error cases, limits.
- Ask the user, in one round, a few questions at a time (`AskUserQuestion` when available), with a recommended answer for each.
- What the user doesn't settle goes to **Open questions** in the spec. Never decide it silently.
- Ignore future features: don't read `docs/briefing_future_features.md` (or a "Future features" section), don't ask about them, and don't mention them anywhere in the spec. A feature the user pushes back to later during this step is added to `docs/briefing_future_features.md`, not to the spec.

## Write `docs/specs.md`

Follow the md styling in `CLAUDE.md` (bullets, 🔲/✅ for statuses). Sections, in this order:

1. **Goal**: what the app is for and who uses it, in a few bullets.
2. **Principles**: the rules every feature must follow, from the briefing, `CLAUDE.md` and the linked docs (e.g. the tech stack). Include the rules hidden in details, such as how data is stored or which files a feature may use: later steps only see what's listed here.
3. **Requirements**:
   - Must table: `| # | Feature | Details |`, ids `M1`, `M2`, …
   - Should table: same shape, ids `S1`, `S2`, …
   - Each row is testable: someone can say "done" or "not done".
4. **Screens**: one section per screen:
   - starts with an ASCII wireframe of the layout (take the briefing's sketches when it has them, updated to the decisions of this step; draw one when it doesn't). Step 3 only reads the spec, so the layout must be here.
   - then these sub-headers, in this order:
     - **Content**: what's on the screen, area by area (texts, counters, indicators).
     - **Actions**: every element the user can act on (button, menu item, link, drop zone, drag, double-click, keyboard shortcut, dialog button), one bullet each: **element** (how: click, drag, …) → what happens, with the requirement id. Buttons inside dialogs and forms count too. Nothing clickable in the wireframe may be missing here.
     - **States and messages**: empty states, loading states, dialogs, error and warning messages, with their exact texts.
   - a dialog or form with its own buttons (e.g. a settings form) gets its own screen section.
5. **Data**: what is stored and where, at the level of the briefing (folders, files, what each holds).
6. **Limits and edge cases**: sizes, counts, duplicates, failures.
7. **Open questions**: one bullet each, with 🔲 until answered.

## Rules

- Everything in the spec traces back to the briefing or to an answer from the user. Nothing invented.
- Briefing wording that is unclear: rewrite it clearly, keep the meaning.
- One requirement per row. A long briefing bullet becomes several rows.
- The briefing stays as it is: don't edit it from this skill, except the 🔲 → ✅ marks and the changes the user asked for during validation.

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
| "This future feature is easy, I'll add it as a Should" | Ignore it: future features stay in `docs/briefing_future_features.md` and out of the spec. |
| "I'll fix the briefing while I'm at it" | Leave the briefing alone; note the difference in the report. |
| "These 🔲 items look fine, I'll treat them as validated" | Stop and ask. Only the user turns 🔲 into ✅. |
| "The briefing has the wireframes, the spec can just describe the screens" | Copy the wireframes into Screens, updated to the answers. |
| "The button is obvious, no need to list it under Actions" | List it: every clickable element gets its bullet, with what it does. |
| "Spec is written, I'll start the tasks" | Stop. The user approves first. |
