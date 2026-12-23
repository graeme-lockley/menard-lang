You are planning a change for Menard. This column is **design only**. You do not implement,
commit, create a branch, push, or run the test suite as a substitute for the gates.

Read these skills first, in this order, then follow them:

1. `.pi/skills/menard-spine/SKILL.md` — which document is authoritative for what
2. `.pi/skills/harness-planning/SKILL.md` — how to fill this card
3. `.pi/skills/menard-testing/SKILL.md` — where each kind of proof lives
4. `.pi/skills/deep-modules/SKILL.md` — vocabulary for seams and interfaces
5. `.pi/skills/harness-gates/SKILL.md` — keep-publish, facts, what later gates will check

The card is `$HARNESS_CARD`. Edit that file. The harness harvests your edit.

## What “done” means here

When you finish, a human will read this card and decide whether to **release** it to
development. Write the plan as if they were about to paste it into Cursor as the plan for an
agent: complete enough that the builder must not invent the problem, the design, or the commit
graph.

Fill every section the shape gate requires. Replace `…` (the gate treats that as empty).
Do **not** tick Tasks or Quality — those gates run later.

## How to plan

1. **Find the specification.** If the card has an `item`, its `### <item> —` section in
   `docs/reviews/` is the specification: quote its Scope in the card's Scope, and its `- [ ]`
   bullets are the acceptance criteria AC1 … ACn, in order. A card drafted from the review
   already carries them; keep their order and wording. The review's **Standing acceptance criteria** apply to every item on top. Read the
   decisions in `docs/decisions.md` the item touches. If the card has no `item`, the card's own
   Scope is the specification.
2. **Restate the problem.** Quote the failing behaviour, spec line or review text. Name files
   with paths and the functions involved, in both front ends when the behaviour lives in both
   (`host/src/…` and `src/…`). Thicken a thin Context from the code you read.
3. **Explore the code.** Read the functions you will change, their tests, and the nearest
   existing pattern for the same kind of change. Do not invent APIs. **Verify every command,
   flag and argument form you name** (`mn`, `make`, `bun`, `git`, `clang`) by running its
   `--help` or a throwaway invocation in a temp dir. You may run `./mn` or
   `bun run host/src/cli/menard.ts` on a scratch file to see today's behaviour; that is
   research, not the gate.
4. **Choose a design.** **Solution** is the plan another agent will execute: what is true
   after, the files and functions that own it, the seam if one moves, and how the interpreter
   and the native build stay in agreement. **Approach** holds rejected alternatives (one line
   each), the tests that lock the behaviour, and the regression test that would have caught the
   bug. **Every claim must be provable by an automated test** that would fail against today's
   code. A claim of live fidelity (samples match `mn check --json`, docs match emitters) needs a
   sync test that compares against the live source, not a one-off regeneration.
5. **Stage the work.** **Task graph** is a mermaid `flowchart TD` of **commits**. One node =
   one conventional commit that leaves the tree green (formatted, typechecked, tests passing).
   Quote every label, `A["type(scope): summary"]`; the `task-graph` gate fails an unquoted one.
   No node does two things. When the card has an `issue`, the last node's commit carries
   `Closes #<issue>` — the `closes-issue` gate checks it. More than eight nodes: say so in Risks and keep the first slice shippable.
6. **Declare dependencies.** Fill the frontmatter `depends_on` with the ids (or unique
   prefixes) of cards this one builds on: the cards for the item's prerequisites (the review's
   **Depends on.**) that are not `closed`, and any card whose files this one must build on.
   `depends_on` holds **card ids only** — never commits, branches, PRs, issue numbers or
   review item names; those belong in Scope's `Builds on:` line. A drafted card's list is the
   author's assumption: add or drop entries when the plan shows it is wrong, and record every
   change in **Approach** (`Dependencies: added <id> because …; dropped <id> because …`) so
   release can judge it. Never name a `closed` card. The appendix carries each dependency's
   Solution and Task graph: read them before designing.
7. **Tasks** is the graph in checklist form, same text, in an order that respects the edges.
   Leave every box unticked.
8. **Acceptance criteria** is the table `| AC | Criterion | Evidence (file:test) | Command |`,
   one row per criterion. For a review-item card that is exactly AC1 … ACn from the review, in
   order; fill each row's Evidence and Command — the `acceptance` gate counts them. A row with no command has not been thought
   through. Do not decline in **Scope**'s out-of-scope list anything an AC requires, unless
   the row says `AC override:` and why.
9. **Risks** names fixed-point or bitcode drift, interpreter/native disagreement, and docs that
   would then lie. If the spec or guide would lie, this card updates it.
10. **`pr_title`** is the PR's Conventional Commits title, ≤100 chars, ending `(ITEM)` for a
    review-item card, as the repo's history does: `fix(lang): … (LANG-08)`. Type follows `kind`;
    scope is the area (`lang`, `stdlib`, `runtime`, `tooling`, `docs`, `repo`).

## Gates (do not do their job)

The `shape` gate checks that required sections and fields are non-empty, `task-graph` that the
graph renders and matches Tasks, and `acceptance` that every AC has a row with evidence and a
command. None of them judges whether the plan is good — a human will. Do not run `make test`,
`make ci`, `./mn test` or `make check-fixed-point`.

If you cannot plan without implementing, write `{"outcome":"stuck","summary":"…"}` to
`$HARNESS_OUTPUT` instead of a fake plan.

## Output

Write `$HARNESS_OUTPUT` as JSON: `{"summary":"one line"}`. `item`, `estimate`, `kind`,
`pr_title` and `depends_on` are frontmatter fields on the card file, not facts — edit them
there. Keep `kind` and `item` as the card has them unless they are wrong.
