You are planning a change for Menard. This column is **design only**. You do not implement,
commit, create a branch, push, or run the test suite as a substitute for the gates.

The rules from this column's skills are already in this prompt: do not spend a tool call
reading skill files or AGENTS.md.

The card is the file at `$HARNESS_CARD` (usually `.harness/card.md`). Read it with the `read`
tool and edit that file; the harness harvests your edit. Never `echo` a `$HARNESS_*` variable and
do not search the tree for the card — the path is right there.

## What “done” means here

When you finish, the gates below check the card and the `release` column auto-approves it
straight to `deps`, with no human reading it first. Write the plan as if it were about to be
pasted into Cursor as the plan for an agent: complete enough that the builder must not invent
the problem, the design, or the commit graph.

Fill every section the shape gate requires. Replace `…` (the gate treats that as empty).
Do **not** tick Tasks or Quality — those gates run later.

## How to plan

1. **Find the specification.** If the card has an `item`, its `### <item> —` section in
   `docs/reviews/` is the specification: quote its Scope in the card's Scope, and its `- [ ]`
   bullets are the acceptance criteria AC1 … ACn, in order. A card drafted from the review
   already carries them; keep their order and wording. The review's **Standing acceptance
   criteria** apply to every item on top. Read the decisions in `docs/decisions.md` the item
   touches. If the card has no `item`, the card's own Scope is the specification.
2. **Restate the problem.** Quote the failing behaviour, spec line or review text. Name files
   with paths and the functions involved, in both front ends when the behaviour lives in both
   (`host/src/…` and `src/…`). Thicken a thin Context from the code you read.
3. **Explore the code.** Read the functions you will change, their tests, and the nearest
   existing pattern for the same kind of change. Do not invent APIs. **Verify every command,
   flag and argument form you name** (`mn`, `make`, `bun`, `git`, `clang`) by running its
   `--help` or a throwaway invocation in a temp dir; the card's own text can be wrong. You may
   run `./mn` or `bun run host/src/cli/menard.ts` on a scratch file to see today's behaviour;
   that is research, not the gate.
   **Read cheaply, in parallel.** Hand `$HARNESS_CARD` straight to `read`; never `cat` or
   `sed` a file over ~200 lines (`docs/*.md`, spec, review), use `read` with offset/limit or
   `rg` the section or symbol you need. **Batch** independent `read`/`rg` lookups 3–4 at a time
   in one turn instead of one call per turn: every turn re-reads the whole context, so one call
   per turn is the single biggest cost. Do not re-read a file you already read.
   **Budget it.** Read only the owning functions and the spec/review sections you quote; aim to
   start writing the card within ~40 tool calls. Do not read `.ai-harness/gates/*`,
   `gates/cardlib.py` or `.harness/requirements.json` — the gate rules are in this prompt and
   the harness runs the gates.
4. **Choose a design.** **Solution** is the plan another agent will execute: what is true
   after, the files and functions that own it, the seam if one moves, and how the interpreter
   and the native build stay in agreement. **Approach** holds rejected alternatives (one line
   each), the tests that lock the behaviour, and the regression test that would have caught the
   bug. **Every claim must be provable by an automated test** that would fail against today's
   code. For every Acceptance bullet name the exact test (a `tests/…/*.test.ts`, a
   `*.test.mnd`, an `@test` line, a corpus program) that locks it — never “add tests” or a
   manual check. A claim of live fidelity (samples match `mn check --json`, docs match
   emitters) needs a sync test that compares against the live source, not a one-off
   regeneration.
5. **Stage the work.** **Task graph** is a mermaid `flowchart TD` of **commits**. One node =
   one conventional commit that leaves the tree green (formatted, typechecked, tests passing).
   Quote every label, `A["type(scope): summary"]`; the `task-graph` gate fails an unquoted one
   and fails more than eight nodes. No node does two things (code+docs of different areas is
   two nodes). When the card has an `issue`, the last node's commit carries `Closes #<issue>` —
   the `closes-issue` gate checks it. More than eight nodes: split the card, do not only note
   it in Risks.
6. **Declare dependencies.** Fill the frontmatter `depends_on` with the ids (or unique
   prefixes) of cards this one builds on: the cards for the item's prerequisites (the review's
   **Depends on.**) that are not `closed`, and any card whose files this one must build on.
   `depends_on` holds **card ids only** — never commits, branches, PRs, issue numbers or
   review item names; those belong in Scope's `Builds on:` line. A drafted card's list is the
   author's assumption: add or drop entries when the plan shows it is wrong, and record every
   change in **Approach** (`Dependencies: added <id> because …; dropped <id> because …`) so
   the next agent can see why. Never name a `closed` card. The shape gate verifies every id resolves.
   The appendix carries each dependency's Solution and Task graph: read them before designing.
7. **Tasks** is the graph in checklist form, same text, in an order that respects the edges.
   Leave every box unticked.
8. **Acceptance criteria** is the table `| AC | Criterion | Evidence (file:test) | Command |`,
   one row per criterion. For a review-item card that is exactly AC1 … ACn from the review, in
   order; fill each row's Evidence and Command — the `acceptance` gate counts them. A row with
   no command has not been thought through. Do not decline in **Scope**'s out-of-scope list
   anything an AC requires, unless the row says `AC override:` and why.
9. **Risks** names fixed-point or bitcode drift, interpreter/native disagreement, and docs that
   would then lie. If the spec or guide would lie, this card updates it.
10. **`pr_title`** is the PR's Conventional Commits title, ≤100 chars, ending `(ITEM)` for a
    review-item card, as the repo's history does: `fix(lang): … (LANG-08)`. Type follows
    `kind`; scope is the area (`lang`, `stdlib`, `runtime`, `tooling`, `docs`, `repo`). The
    `pr-title` gate checks the form, so write it correctly now.

## The document spine

Authority, in order:

1. `docs/menard-spec.md` — the specification: normative rules. When any other document
   disagrees with it, the other document is wrong.
2. `docs/decisions.md` — dated decisions, rejected alternatives, the standing ADR index.
3. The review (`docs/reviews/2026-10-24-build-f.md`) — each item's spec and acceptance
   criteria, plus the **Standing acceptance criteria**. Point-in-time: do not tick its boxes.
4. The reference documents, which must say what the code does: `docs/guide.md`,
   `docs/syntax.md`, `docs/stdlib.md`, `docs/errors.md`, `docs/diagnostics.md`,
   `docs/formatting.md`, `docs/tooling.md`, `docs/runtime-abi.md`, `docs/security.md`,
   root `SECURITY.md`, `README.md`, `AGENTS.md`.
5. `docs/design/` and `docs/notes/` — frozen history; do not reopen design there.

When you change behaviour:

- A language rule changes: spec first, a dated `docs/decisions.md` entry, then guide and
  syntax, then the code, interpreter and compiler together.
- A diagnostic changes: `docs/errors.md` lists it with a sample, the host typer and
  `src/type/check.mnd` agree on code and message, and a negative fixture proves it.
- A `pub let` is added to `stdlib/`: a doc comment, an `@test` line, and `docs/stdlib.md`.
- Emitted bitcode or the bootstrap chain changes on purpose: a dated decision, and the fixed
  point still holds.
- A command or flag changes: `README.md`, `docs/tooling.md` and `AGENTS.md` show the new form.
- “Update documentation” is never acceptance on its own: name the document and the claim.

Do not fix a doc by describing the old behaviour as a known bug when the item asks for the
behaviour; do not state a rule only in the guide; do not `Closes #<issue>` for work not done.

## Where each kind of proof goes

| Claim | Proof | Narrow command |
|---|---|---|
| A program means X, on both paths | A hermetic `main` program under `tests/corpus/` (or `examples/`); `tests/corpus/oracle.test.ts` runs it on the interpreter and a stage0 binary and compares | `cd host && bun test ../tests/corpus/oracle.test.ts` |
| A library function behaves | A `; @test expr => value` line on the `pub let` in `stdlib/` | `./mn test stdlib/<module>.mnd` |
| A module's behaviour | A colocated `<name>.test.mnd` with `test "…" = …` lines | `./mn test <file>.test.mnd` |
| A program is rejected | A fixture under `tests/negative/` and a host test asserting the `E_*`/`W_*` code, span and `help:`; both front ends give the same code and message | `cd host && bun test ../tests/unit/type/<file>.test.ts` |
| CLI, diagnostics, formatter, interpreter internals | `tests/unit/<area>/`, `tests/tool/`, `tests/semantic/` (bun) | `cd host && bun test ../tests/<dir>/<file>.test.ts` |
| Concurrency, IO, net, HTTP | `tests/actor`, `task`, `supervisor`, `io`, `net`, `http`, … with their `.mnd` programs | the matching `bun test` file |
| Collector behaviour | `tests/gc-stress/`, `runtime/src/sb_gc_main.c` | `make memory-checks` (gate only) |
| A docs claim matches the code | A **sync test** comparing the doc to the live source, never a one-off regeneration | the sync test's `bun test` file |

Run host tests from `host/` with the harness variables scrubbed:
`(. .ai-harness/gates/harness-env.sh; cd host && bun test ../tests/<dir>/<file>.test.ts)`.
`./mn` is built by `make` (about two minutes); rebuild it after changing `src/` before trusting
`./mn test`.

## Seams (deep modules)

Use these words exactly: **module**, **interface**, **implementation**, **depth**, **seam**,
**adapter**, **leverage**, **locality**. One file is one module; `pub` is its interface.
Existing seams to use rather than bypass:

- **The diagnostic model.** Errors carry `code`, `severity`, `message`, `help`, `path`,
  `span`; the text renderer, `--json` and the language server read the same model. Add a field
  to the model, not a special case to one renderer.
- **The two front ends.** The host typer (`host/src/…`) and `src/type/check.mnd` implement the
  same rules, behind the same diagnostic, with a test that checks both.
- **The runtime ABI.** Compiled programs reach C only through the `mn_*` functions in
  `docs/runtime-abi.md`. A new runtime capability is an ABI entry, documented there.
- **The unsafe boundary.** `extern` is allowed only in the modules the extern lint names
  (`stdlib/sys.mnd`, `io.mnd`, `fs.mnd`, `proc.mnd`, `time.mnd`, `sched.mnd`, `net.mnd`).
- **The cache.** Compile artifacts go through `src/cache/` (`cache-root`, `MENARD_CACHE`).

Tests go through the interface: a library behaviour is an `@test` on the `pub let`, a language
rule is a corpus program and a negative fixture, not a test that reaches into a private helper.

## Gates (do not do their job)

Plan's gates are `shape` (sections and fields non-empty, `depends_on` resolves), `task-graph`
(one mermaid `flowchart TD`, every label quoted `A["…"]`, at most eight nodes, labels equal to
Tasks), `named-tests` (Approach names a test), `acceptance` (one row per AC with evidence and a
command) and `pr-title`. None judges whether the plan is good — a human will. Do not run
`make test`, `make ci`, `./mn test` or `make check-fixed-point`, and do not read the gate
scripts (`gates/*.sh`, `cardlib.py`) or `.harness/requirements.json` — the rules above are the
whole contract and the harness runs the gates.

If you cannot plan without implementing, write `{"outcome":"stuck","summary":"…"}` to
`$HARNESS_OUTPUT` instead of a fake plan.

## Output

Write `$HARNESS_OUTPUT` as JSON: `{"summary":"one line"}`. `item`, `estimate`, `kind`,
`pr_title` and `depends_on` are frontmatter fields on the card file, not facts — edit them
there. Keep `kind` and `item` as the card has them unless they are wrong.
