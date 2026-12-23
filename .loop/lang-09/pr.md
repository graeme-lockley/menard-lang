## Item

- Item: LANG-09
- Closes: #16
- Backlog row: updated in this PR

## What changed

# LANG-09 — Operator-spacing diagnostics and a real `help:`

## Files changed

### Heuristic (shared spacing suggestion)
- `host/src/diagnostic/operator-spacing.ts` (new) — `operatorSpacingHelp`
- `src/diag/operator-spacing.mnd` (new) — Menard twin
- `host/src/diagnostic/index.ts` — re-export
- `tests/unit/diagnostic/operator-spacing.test.ts` (new) — AC3 matrix on the pure helper

### Typer unbound-variable help
- `host/src/type/check.ts` — attach spacing help on unbound variables
- `src/type/check.mnd` — same via `err-help!` + `operator-spacing-help`
- `tests/unit/type/operator-spacing.test.ts` (new)
- `tests/negative/bad-op-spacing-plus.mnd` (new) — both-typers lock

### Lex / parse glued `==` / `!=` help
- `host/src/reader/lex.ts` — `LexErr.help?`; glued `==`/`!=`; do not absorb `!` before `=`
- `host/src/reader/parse.ts`, `host/src/reader/read.ts` — optional `help` on parse errors
- `host/src/diagnostic/diagnostic.ts` — `parseErrorToDiagnostic` copies `help`
- `src/reader/read.mnd` — `ParseError.help`; `perr-at-help`; glued-eq arm
- `src/mn.mnd`, `src/cache/sep.mnd` — `report-parse-error` → `report-span-help` / `report-at-help`
- `src/tools/pool-dump.mnd`, `src/tools/read-roundtrip.mnd` — match updated `ParseError`
- `tests/negative/bad-op-spacing-eq.mnd` (new)
- `tests/unit/reader/surface.test.ts`, `tests/unit/diagnostic/format.test.ts`, `tests/unit/diagnostic/json.test.ts` — help assertions + host≡native JSON

### CLI `--help` (AC5)
- `host/src/cli/args.ts`, `host/src/cli/menard.ts` — `--help` / `<cmd> --help` exit 0; unknown still usage exit 2
- `src/mn.mnd` — same for native driver
- `tests/unit/cli/help.test.ts` (new)

### Printer contract (AC7)
- `tests/unit/reader/surface.test.ts`, `tests/unit/reader/roundtrip.test.ts` — spaced ops + preserved `n+1` bytes (no fmt subcommand)

### Docs (AC6)
- `docs/syntax.md` §1.2/§1.3
- `docs/guide.md` “Values and functions”
- `docs/diagnostics.md` — drop LANG-09 deferral for operator-spacing help
- `docs/errors.md` — `E_PARSE` + unbound-variable `E_TYPE_UNBOUND` samples gain `help`

## Acceptance criteria

- **AC1:** `let x = n+1` → `E_TYPE_UNBOUND` with help `operators need a space on both sides; did you mean \`n + 1\`?` and span covering `n+1` (unit + negative fixture).
- **AC2:** `a==b` → `E_PARSE` / `unexpected character` with `help: did you mean a == b?` (and `!=` likewise).
- **AC3:** Suggest for `x-1`, `i<n`, `f(x-1)`, `a*b`; no suggest for `is-negative`, `f+` (helper), `github:owner/repo@v1`, `std/list`, `f-1` (pure helper + typer unbound cases).
- **AC4:** Text order is header / source / caret / `help:`; JSON has `help`; host diagnose and `./mn check --json` agree on the new fixtures.
- **AC5:** `mn --help` / `mn check --help` / host twins exit 0 with command or flag text; `mn --bogus` / host `--bogus` exit 2 with usage.
- **AC6:** The four doc paths updated; LANG-09 deferral removed from `docs/diagnostics.md`.
- **AC7:** Printer contract tests: `1  +  2` → `1 + 2`; ident `n+1` unchanged.

## Could not / notes

- No new `E_OPERATOR_SPACING` code (per plan: help on existing codes).
- Full `mn fmt` left to TOOL-01; AC7 is printer contract tests only.
- Rebuilt `./mn` locally so native `--json` / `--help` tests could pass against the updated Menard sources; the driver still owns the git boundary and the full gate.

## Acceptance criteria coverage

- AC1 — met
- AC2 — met
- AC3 — met
- AC4 — met
- AC5 — met
- AC6 — met
- AC7 — met

## Checks

- [x] `make` (cold `~/.menard` on the first attempt)
- [x] `make ci`
- [x] `./mn test`
- [x] `make check-fixed-point`
- [x] `make backlog-check`
- [x] Interpreter and native build agree on the new behaviour
- [x] No acceptance criterion is left unticked
- [x] `docs/backlog.md` is updated in this PR
- [x] Independent review pass: every acceptance criterion met (7 checked)

## Notes

Dual-host spacing help is implemented in parallel (TS + Menard twins for the heuristic, lexer glued-eq path, typer unbound path, fmt via read→print). Negative fixtures plus `both-typers` cover code/message agreement; JSON host/native help equality is asserted for the two LANG-09 fixtures. Backlog still lists LANG-09 as ready (not falsely done). No stubs, skips, or weak asserts found in the LANG-09 tests.
