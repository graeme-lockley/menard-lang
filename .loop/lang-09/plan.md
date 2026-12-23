# LANG-09 — Operator-spacing diagnostics and `help:`

## Scope

| File | Change |
| --- | --- |
| New [`host/src/diagnostic/operator-spacing.ts`](host/src/diagnostic/operator-spacing.ts) | Pure `operatorSpacingHelp(name): string \| undefined` — shared heuristic (below). |
| New [`src/diag/operator-spacing.mnd`](src/diag/operator-spacing.mnd) | Menard twin of the same heuristic + help string builders. |
| [`host/src/type/check.ts`](host/src/type/check.ts) | On unbound **variable** (`err` ~1215 / ~1218), pass `help` from `operatorSpacingHelp(n)` when `Some`. Leave constructor-unbound help paths alone. |
| [`src/type/check.mnd`](src/type/check.mnd) | Same in `infer-sym-global`: `err-help!(…, operator-spacing-help(name))`. |
| [`host/src/reader/lex.ts`](host/src/reader/lex.ts) | Before the generic `unexpected character` fallthrough (~610): detect glued `==` (and `!=` the same way). Keep message `unexpected character`; attach `help: did you mean <left> == <right>?` when left (last ident tok) and right (following ident/atom) are recoverable. Extend `LexErr` with optional `help?`. |
| [`src/reader/read.mnd`](src/reader/read.mnd) | Twin at the `else -> unexpected character` arm (~741). Extend `ParseError` with `help: Maybe Str`; `perr-at` / `perr` default `None`; add help-aware constructor for glued `==`. |
| [`host/src/diagnostic/diagnostic.ts`](host/src/diagnostic/diagnostic.ts) | `parseErrorToDiagnostic` copies `error.help` onto `Diagnostic.help`. |
| [`src/mn.mnd`](src/mn.mnd) | `report-parse-error` → `report-span-help` with `e.help`. Add `--help` to `mn-flags()`; `mn --help` prints command list (exit 0); `mn <cmd> --help` prints that command’s flags (exit 0); keep `mn --bogus` → `usage()` exit 2. |
| [`host/src/cli/args.ts`](host/src/cli/args.ts) + [`host/src/cli/menard.ts`](host/src/cli/menard.ts) | Parse `--help` / `<check\|run> --help` the same way; exit 0 with text; unknown still exit 2 + usage. |
| [`host/src/reader/print.ts`](host/src/reader/print.ts) / [`src/reader/print.mnd`](src/reader/print.mnd) | No behaviour change expected — already spaces AST binary ops and preserves ident bytes. AC7 is locked by tests only. |
| Docs | [`docs/syntax.md`](docs/syntax.md) §1.2/§1.3 (cross-link the diagnostic); [`docs/guide.md`](docs/guide.md) “Values and functions” (warn `n+1` is one name); [`docs/diagnostics.md`](docs/diagnostics.md) (drop LANG-09 deferral once help exists); [`docs/errors.md`](docs/errors.md) (`E_PARSE` + `E_TYPE_UNBOUND` samples gain `help`). |

**Chosen defaults (pinned):**

- Keep codes `E_TYPE_UNBOUND` and `E_PARSE` (no new `E_OPERATOR_SPACING`). Help carries the spacing hint.
- Heuristic for `operatorSpacingHelp(name)` — suggest only when all hold:
  1. Name contains neither `:` nor `@`.
  2. Exactly one split on a single-byte op from `+ - * / % < >` into non-empty `L`/`R`.
  3. Each side is a *simple atom*: `[A-Za-z_][A-Za-z0-9_]*` or `[0-9]+`.
  4. Reject kebab: op `-` and `R` starts with a letter (`is-negative`).
  5. Reject module path: op `/` and both sides letter-starting (`std/list`).
  6. Reject float-family name: op `-`, `L == "f"`, `R` all digits (`f-1`).
  7. Empty `R` rejects trailing ops (`f+`).
- Help text when matched: `operators need a space on both sides; did you mean \`L op R\`?`
- AC7 in this item = printer contract tests only; full `mn fmt` stays TOOL-01.
- AC5 implements the `--help` slice only (not TOOL-02 `--version` / `--print-toolchain`).

```mermaid
flowchart TD
  src[Source token] --> lex{Lexer}
  lex -->|glued ==| parseHelp["E_PARSE + help did you mean a == b?"]
  lex -->|ident n+1| typer{Typer unbound}
  typer --> hint{operatorSpacingHelp}
  hint -->|match| unboundHelp["E_TYPE_UNBOUND + spacing help"]
  hint -->|no match| unboundPlain["E_TYPE_UNBOUND no help"]
```

## Acceptance criteria → evidence

| AC | Change | Evidence (file:test) | Command |
| --- | --- | --- | --- |
| AC1 | Unbound `n+1` → `E_TYPE_UNBOUND`, help `operators need a space on both sides; did you mean \`n + 1\`?`, span = whole ident | `tests/unit/type/operator-spacing.test.ts`: `n+1` help + span; `tests/negative/bad-op-spacing-plus.mnd` in both-typers | `bun test tests/unit/type/operator-spacing.test.ts` / `bun test tests/negative/both-typers.test.ts` |
| AC2 | Glued `a==b` → `E_PARSE` + `help: did you mean a == b?` | `tests/unit/reader/surface.test.ts` (extend glued-`==` case); `tests/unit/diagnostic/format.test.ts` / `json.test.ts` assert help | `bun test tests/unit/reader/surface.test.ts tests/unit/diagnostic/format.test.ts tests/unit/diagnostic/json.test.ts` |
| AC3 | Suggest matrix: `x-1`, `i<n`, `f(x-1)`, `a*b` yes; `is-negative`, `f+`, `github:owner/repo@v1`, `std/list`, `f-1` no | `tests/unit/diagnostic/operator-spacing.test.ts` table-driven on the pure helper; typer cases for unbound yes/no | `bun test tests/unit/diagnostic/operator-spacing.test.ts tests/unit/type/operator-spacing.test.ts` |
| AC4 | Text order `path:line:col: error[CODE]: …` / source / caret / `help:`; JSON `help` field; host ≡ native | Extend `format.test.ts` + `json.test.ts` (host CLI + `describe.skipIf(!hasMn)` native `./mn check --json` on a glued-op fixture) | `bun test tests/unit/diagnostic/format.test.ts tests/unit/diagnostic/json.test.ts` |
| AC5 | `mn --help` / `mn check --help` exit 0 with command/flag text; `mn --bogus` exit 2 + usage; host CLI twin | New `tests/unit/cli/help.test.ts` (spawn host + native when present) | `bun test tests/unit/cli/help.test.ts` |
| AC6 | Docs named in AC updated | Grep/readability check in review; no runtime test — treat doc edits as the deliverable, covered by the implement session’s checklist against §1.2/§1.3, guide, diagnostics, errors | (manual against the four paths; driver does not require a test command here — use `test -f` only if needed) `rg -n "did you mean|operators need a space|n\\+1" docs/syntax.md docs/guide.md docs/diagnostics.md docs/errors.md` |
| AC7 | Printer keeps one space around AST binary ops; never rewrites ident bytes (`n+1` stays `n+1`) | Extend `tests/unit/reader/surface.test.ts` / roundtrip: print `1  +  2` AST → `1 + 2`; print sym `n+1` unchanged | `bun test tests/unit/reader/surface.test.ts tests/unit/reader/roundtrip.test.ts` |

## Steps

1. **Heuristic module (host + Menard)** — add `operatorSpacingHelp` / `operator-spacing-help` with the pinned rules; unit-test the AC3 matrix against the pure function first (red → green).
2. **Typer wiring** — pass help from the helper at unbound-variable sites in both typers; add `tests/unit/type/operator-spacing.test.ts` and a `tests/negative/bad-op-spacing-*.mnd` fixture so `both-typers` locks code+message (+ help checked on host diagnose / `--json`).
3. **Lex / parse help for `a==b`** — extend `LexErr` / `ParseError` with optional help; specialize glued `==` (and `!=` same pattern); thread through `parseErrorToDiagnostic` and `report-parse-error` → `report-span-help`; extend surface + diagnostic format/json tests.
4. **CLI `--help`** — register and dispatch on both CLIs; add `tests/unit/cli/help.test.ts` for AC5 exit codes and stdout shapes (command list vs per-command flags vs usage).
5. **Printer contract tests (AC7)** — assert spaced ops + preserved idents; no `fmt` subcommand.
6. **Docs (AC6)** — update the four files; remove the LANG-09 “deferred” sentence in `docs/diagnostics.md`; add `help` to `E_PARSE` / unbound-variable samples in `docs/errors.md`.

Each step leaves the tree buildable (helper behind tests → typer → lex → CLI → docs).

## Agreement and regression

- Dual implementation: every behavioural change lands in both TypeScript and Menard twins (`operator-spacing`, typer unbound, lex `==`, CLI help, print already dual).
- Agreement check: `tests/negative/both-typers.test.ts` on a new glued-op negative file (code + message); `json.test.ts` native `./mn --json` block for help field parity with host `diagnose` / `menard check --json`.
- Regression that would have caught the bug: a test that `let x = n+1` yields help containing `` `n + 1` `` and that `is-negative` / `f-1` unbound (or the pure helper) yield no spacing help — absent today, added under AC1/AC3.

## Out of scope

- New error code `E_OPERATOR_SPACING` (DOC-05 may still mention it later; this item uses help on existing codes).
- Full `mn fmt` / `fmt --check` / `make fmt-check` (TOOL-01).
- TOOL-02 `--version` / `--print-toolchain`.
- Full DOC-05 catalogue pass beyond the samples this item’s codes need.
- Changing identifier character classes or requiring spaces for `+` inside idents.
- Suggesting on bound names (no diagnostic when `f-1` is defined and used).
