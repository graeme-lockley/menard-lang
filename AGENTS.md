# Agent notes

Start with [docs/reference.md](docs/reference.md): the one-page reference for
lexical rules, special forms, types, patterns, conventions, the top 40 stdlib
functions and the `E_`/`W_` diagnostic prefixes.

## Build and test

Bootstrap host dependencies once with `(cd host && bun install --frozen-lockfile)`.

| Command | What it does |
|---|---|
| `make` | Bootstrap `./mn` with the interpreter and link it with clang |
| `make test` | Host unit, corpus, fuzz, semantic, negative and language tests |
| `make check-fixed-point` | Stage0/stage1/stage2 bootstrap, `bc0 == bc1`, corpus agreement |
| `make memory-checks` | Collector bound and `StringBuffer` reclaim |
| `make native-test` | Run `./mn test` over the colocated `*.test.mnd` suite |
| `mn test` | Run `@test` lines in the named file or the current directory (needs `./mn`) |
| `mn fmt --check` | Fail with a diff when a `.mnd` file is not canonical |
| `make docs-check` | Run every docs sync and snippet test via the host CLI, with no `./mn` |
| `make stability-lint` | Check stdlib tier markers, docs/spec sync, and no user `@internal` imports |
| `mn doc --check` | Check doc comments and `docs/stdlib.md` rows (same check as `make docs-check`); never serves or writes |

Every stdlib module header declares one tier: `@stable` (signature and
behaviour promised), `@experimental` (may change), or `@internal` (no promise;
user code may not import it). `tools/stability-lint.ts` is the tier map single
source of truth; `make stability-lint` checks the markers, `docs/stdlib.md`
and spec §2.8.3, and refuses internal imports outside `stdlib/`, `src/` and
`tests/`. `std/net`, `std/http` and `std/rest` are native-only; under `mn
inter` their result operations return `Err(Net.Unsupported)`.

## Top traps

- **Operators need spaces.** `1+2` is a parse error and `n+1` is one
  identifier (an unbound variable); write `1 + 2`. `?` needs a space before
  it and a delimiter after it; `??` needs whitespace on both sides.
- **`;` is a comment.** It runs to the end of the line, not a statement
  separator.
- **Nullary constructors are values, no `()`.** Write `None` and `Red`, not a
  call with empty parentheses; the call form is `E_TYPE_NULLARY_CALL`.
- **`?` propagates and `??` defaults.** `?` early-returns `None`/`Err` from a
  matching `Maybe`/`Result` function (otherwise `E_TYPE_QUESTION_RETURN`); `??`
  supplies a fallback and discards the `Err` payload.
- **No currying.** A function takes its arguments in one call;
  `List.map(f)` is not a partially applied function.
- **Ambiguous lambda parameters need annotations.** A lambda argument sees
  the call's other argument types, so `List.map(fn (p) = p.1, [(1, 2)])`
  typechecks; a lambda with no expected type, e.g. `let f = fn (p) = p.1`,
  fails with `E_TYPE_AMBIGUOUS_LAMBDA`, whose help names the parameter to
  annotate.
- **`while` exists.** It tests a condition, yields `Unit`, and carries state in
  a `Ref`.
- **`defer` is LIFO and does not run on `panic`/`exit`.** It is block-scoped
  and runs on normal exit, `return`, `recur`, and cancellation.
- **`Int.from-str` is the only integer parser.** The removed `Int` `parse` is
  gone; `from-str` returns `Maybe Int` and `None` for invalid or out-of-range
  input.
- **Float is orderable and `show` is constructor-call text.** Float has one
  total order (including `nan`), and `show` prints `Some(1)`, `Point(1, 2)`,
  and `None` in constructor-call form.
- **Network (`std/net`, TLS, `std/http`) is native-only.** Under `mn inter`
  Result operations return typed `Err(Net.Unsupported)` and close operations
  are documented no-ops.

## Repo map

| Path | What it is |
|---|---|
| `src/` | Menard compiler pipeline |
| `host/` | TypeScript reference interpreter and CLI |
| `runtime/` | C runtime and GC |
| `stdlib/` | Standard library, in Menard |
| `assets/` | Fixed browser assets, including `assets/doc/` for `mn doc` |
| `docs/` | Specification, guide, syntax, library and decisions |
| `examples/` | Short runnable programs |
| `tests/` | Host tests, corpus, negative fixtures and semantic tests |
| `tools/` | Repository and documentation checks |
| `Makefile` | Build, test, bootstrap and check recipes |
| `VERSION` | The single Menard semver string |
| `.ai-harness/` | The card board, prompts and gates ([README](.ai-harness/README.md)) |
| `.pi/` | Agent skills ([skills](.pi/skills/)) |

## Changing the language

Walk this checklist in order; keep both front ends and both back ends moving
in the same change.

1. Update both front ends and typers: `host/src/reader`,
   `host/src/type/check.ts`, `src/reader`, and `src/type/check.mnd`.
2. Update the surface stages: `src/reader`, `src/desugar`, and
   `src/emit/lower.mnd` (plus emit/writer stages when lowering changes).
3. Change the runtime/ABI (`runtime/src`, `docs/runtime-abi.md`) when the
   value model changes.
4. Keep both evaluators in step: `host/src/interp/eval.ts` and the native
   emitted path.
5. Move the docs: `docs/menard-spec.md`, `docs/decisions.md`,
   `docs/guide.md`, `docs/syntax.md`, `docs/stdlib.md`, and
   `docs/errors.md`/`docs/diagnostics.md` as applicable.
6. Add proof: a corpus oracle program in `tests/corpus`, negative fixtures in
   `tests/negative` exercised through both typers, and unit tests in the
   matching `tests/` area.
7. Run `make check-fixed-point` when `src/` changes, before handing off.

## Source model

All compiler, stdlib, runtime, and test code is Menard source. The host
TypeScript under `host/` is only the reference interpreter and oracle for
running that source; it is not a compiler. There is no TypeScript REPL:
`mn eval` and the REPL are Menard (TOOL-13).

## Delivery with ai-harness

Cards on the ai-harness `build` board (`.ai-harness/`, see its
[README](.ai-harness/README.md)) are delivered by Pi agents. The column prompts in
`.ai-harness/prompts/` carry their own rules and do not tell an agent to read a skill as a
startup step; the skills below (in [`.pi/skills/`](.pi/skills/)) are for session agents and
humans:

| Skill | When |
|---|---|
| `harness-planning` | Filling a card in the plan column |
| `harness-gates` | Columns, keep-publish, facts, what a gate will check |
| `menard-spine` | Which document is authoritative; what moves with a behaviour change |
| `menard-testing` | Where the proof lives: corpus agreement, negative fixtures, `@test`, host tests |
| `deep-modules` | A seam or interface is moving |
| `conventional-commits` | Creating a commit |
| `incremental-commits` | Walking the Task graph in the build column |
| `harness-session` | Operating the board from the interactive session (`harness` CLI, runbooks) |

## Machine-readable diagnostics

Prefer structured errors over parsing caret diagrams:

```bash
./mn check --json path/to/file.mnd
bun run host/src/cli/menard.ts check --json path/to/file.mnd
```

Stdout is one JSON object `{ "version": 1, "diagnostics": [ … ] }` (schema in
[`docs/diagnostics.md`](docs/diagnostics.md)). Each diagnostic has
`code`, `severity`, `message`, optional `help`, `path`, and
`span: { start, end, line, column }`. No human text is interleaved on stdout.

`mn build --json`, `mn test --json`, and the compile phase of `mn run --json`
use the same schema. A runtime panic under `--json` is one
`{ "kind": "panic", … }` object on **stderr**; the program's own stdout is
unchanged.

The language server (TOOL-04, `mn lsp`) consumes this same diagnostic model.
Code catalogue and sample objects: [`docs/errors.md`](docs/errors.md).

## Formatting before a commit

The **last step before a commit** that touches `.mnd` files is to format
them:

```bash
mn fmt path/to/touched.mnd…          # or: bun run host/src/cli/menard.ts fmt …
mn fmt --check path/to/touched.mnd…  # verify; exit 1 with a diff if dirty
make fmt-check                       # whole trees: src/, stdlib/, examples/, tests/
```

Canonical style: [`docs/formatting.md`](docs/formatting.md). Tooling overview:
[`docs/tooling.md`](docs/tooling.md).
