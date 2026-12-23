---
name: harness-planning
description: >-
  Fill a Menard story card to Cursor-plan quality: Solution, Approach, mermaid
  Task graph of commits, unticked Tasks, an AC evidence table, Risks. Use in the
  plan column. Do not implement.
---

# Planning a Menard card

You are writing a plan another agent will execute without you. The human releases the card
only if they would paste this into Cursor as the plan.

## The specification

A card with an `item` delivers that review item: its `### <item> —` section in
`docs/reviews/`. That section's Scope is the card's Scope, and its `- [ ]` bullets are the acceptance criteria
AC1 … ACn, in order. The review's **Standing acceptance criteria** apply on top. A card with no
`item` (harness work, a fix found in review) is specified by its own Scope.

## Sections

| Section | Must contain |
|---|---|
| Scope | One problem (the review item's scope), explicit out of scope, `Builds on:` |
| Context | Paths and functions in both front ends where the behaviour lives in both; the spec rule or decision |
| Solution | Chosen design, files, seams, what is true after, how interpreter and native agree |
| Approach | Staging, the tests that lock it, the regression test that would have caught it, rejected alternatives (one line each) |
| Task graph | mermaid `flowchart TD`; nodes = commits; edges = dependencies. Replace the `…` skeleton. |
| Tasks | Same nodes as a checklist, **unticked**. A lone `- [ ] …` is empty to the gate. |
| Acceptance criteria | `| AC | Criterion | Evidence (file:test) | Command |`, one row per AC |
| Risks | Fixed point, bitcode, agreement, docs that would lie, land conflicts |

## Acceptance criteria → evidence

```
| AC | Criterion | Evidence (file:test) | Command |
| --- | --- | --- | --- |
| AC1 | `mn check --json` writes one JSON object… | `tests/unit/diagnostic/json.test.ts` "single object" | `cd host && bun test ../tests/unit/diagnostic/json.test.ts` |
```

- For a review-item card, exactly AC1 … ACn from the review, in order: the `acceptance` gate
  counts the review's bullets and fails a missing or extra row, or one with no evidence or
  command.
- Evidence is a test that would fail today. A manual check is not evidence.
- A claim of live fidelity (docs or samples match the code) needs a sync test against the live
  source.
- Do not decline in out of scope anything an AC requires, unless the row says
  `AC override:` and why.

## Task graph rules

- **Quote every node label**: `A["type(scope): summary"]`. Commit subjects contain `(scope)`,
  and Mermaid reads `(` inside an unquoted `[...]` label as a node shape, so the diagram fails
  to render. Never put `"` inside a label. Only `["…"]` nodes are accepted.
- Each label is the exact text of its Tasks line (the `task-graph` gate compares them).

```mermaid
flowchart TD
    A["fix(types): reject a nine-argument closure in the host typer"] --> B["fix(types): reject a nine-argument closure in check.mnd"]
    B --> C["test(lang): add the closure-arity negative fixture and corpus program"]
    C --> D["docs(lang): state the closure arity limit in the spec and errors"]
```

- One node, one conventional commit, tree green after that commit (formatted, typechecked,
  tests passing).
- A node that says “implement X and update docs” is two nodes.
- A card with an `issue`: its last node's commit carries `Closes #<issue>`.
- More than eight nodes: ship a first slice; say so in Risks.

## Fields

Keep `item` as given. Set `estimate` (`s`/`m`/`l`), keep `kind`
(`defect`/`refactor`/`gap`/`improvement`) accurate, and write `pr_title`: a Conventional
Commits title ≤100 chars, type from `kind`, scope the area, ending `(ITEM)` for a review-item card
— `fix(lang): enforce the closure arity limit in the front end (LANG-08)`.

## Dependencies

Fill `depends_on` as a frontmatter list of card ids or unique prefixes this card builds on:

- the cards for the item's prerequisites that are not `closed` (a drafted card already names
  them; add, do not drop);
- every card named in Scope's `Builds on:`, and any card whose files this one must build on.

Never name a `closed` card. Leave it empty when there are none. The prompt appendix carries
each dependency's Solution and Task graph: read them before designing.

## Not your job

Do not implement, commit, branch, push, land, tick Tasks, or tick Quality. Gates and later
columns own those.
