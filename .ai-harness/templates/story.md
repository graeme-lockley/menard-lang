---
id: story
version: 1
fields:
  - name: item
    type: string
    guidance: "The review item this card delivers (e.g. `LANG-05`), or empty for work outside the review. Its `### LANG-05 —` section in docs/reviews/ is the specification and its `- [ ]` bullets are the acceptance criteria AC1 … ACn."
  - name: issue
    type: string
    guidance: "The GitHub issue number this card closes (e.g. `81`), or empty. A commit must say `Closes #<issue>`."
  - name: phase
    type: string
    guidance: "The review phase (1–5, §9 of the review). The release column releases a card ahead of its phase only on purpose."
  - name: kind
    type: enum
    values: [defect, refactor, gap, improvement]
    guidance: "defect = wrong or unsafe now; refactor = same behaviour, clearer code; gap = spec/docs/product hole; improvement = better but not required."
  - name: estimate
    type: enum
    values: [s, m, l]
    guidance: "s = one column of work; m = a handful of commits; l = split if the Task graph has more than ~8 nodes."
  - name: pr_title
    type: string
    guidance: "Conventional Commits title for the PR, <=100 chars, ending `(ITEM)` for a review-item card, e.g. `fix(lang): enforce the closure arity limit in the front end (LANG-08)`. Type follows kind; scope is the area (`lang`, `stdlib`, `runtime`, `tooling`, `docs`, `repo`). Written by the plan column."
  - name: depends_on
    type: list
    guidance: "Card ids or unique prefixes this card builds on (the cards for the item's prerequisites that are not yet closed); leave empty when none."
sections:
  - heading: Scope
    guidance: "What changes, what stays out, and which card this follows (`Builds on:`). For a review-item card, quote the item's Scope and link it."
  - heading: Context
    guidance: "Where in src/, host/, runtime/, stdlib/ and docs/ this lives, the spec rule or decision it touches, and how a reviewer would see the failure today."
  - heading: Solution
    guidance: "The plan's chosen design: what is true after, files, seams, and how the interpreter and the native build stay in agreement. Why not the alternatives."
  - heading: Approach
    guidance: "How the work is staged, which tests lock behaviour, and what the human must not have to guess. Name at least one concrete test — a `*.test.mnd`, `*.test.ts`, `@test` line or `test(\"…\")` case — so the `named-tests` gate passes."
  - heading: Task graph
    guidance: "A mermaid flowchart TD of small incremental changes. Nodes are commits; edges are dependencies. No node does two things. Quote every label, A[\"type(scope): summary\"], and use the same text as its Tasks line."
  - heading: Tasks
    kind: checklist
    guidance: "One checkbox per graph node, in an order that respects the edges. Tick each as its commit lands. The plan writes these; the build ticks them; do not tick them during planning."
  - heading: Acceptance criteria
    guidance: "A table, one row per criterion: | AC | Criterion | Evidence (file:test) | Command |. For a review-item card the rows are the item's criteria, AC1 … ACn, in order; the standing criteria of the review apply on top."
  - heading: Risks
    guidance: "What could go wrong: fixed-point or bitcode drift, interpreter/native disagreement, docs that would then be lying, a land conflict."
  - heading: Work log
    guidance: "What the build actually did: commits, leftover, and anything the gates will not see."
  - heading: Review
    guidance: "Qualitative verdict against Scope, Solution, Task graph and every AC, with evidence. Written by the review column, not the build."
  - heading: Quality
    kind: checklist
    guidance: "Ticked only by the review column, honestly."
---

## Scope

Builds on: …

## Context

## Solution

…

## Approach

…

## Task graph

…

## Tasks

- [ ] …

## Acceptance criteria

| AC | Criterion | Evidence (file:test) | Command |
| --- | --- | --- | --- |
| AC1 | … | … | … |

## Risks

## Work log

## Review

## Quality

- [ ] Matches the Solution and Task graph; no extra scope
- [ ] Every acceptance criterion is met, with its evidence named in Review
- [ ] Tests prove the claim: they would fail against the old behaviour; no skipped tests, `@test true` or loosened assertions
- [ ] The interpreter and the native build agree, and a corpus program or test proves it
- [ ] The named docs (spec, guide, stdlib, errors, decisions) say what the code does
- [ ] `Closes #<issue>` is right, or the card has no issue
- [ ] Commits are small, conventional, and carry `Card: <guid>`
