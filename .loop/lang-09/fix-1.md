# LANG-09 — Operator-spacing diagnostics and a real `help:`

## Why this pass

The previous attempt satisfied AC1–AC6 and the gate, but independent review
failed AC7: the acceptance criterion requires a real `mn fmt` (TOOL-01 slice)
that spaces AST binary operators and never rewrites identifier bytes. The plan
had scoped AC7 to printer contract tests only; **the acceptance criterion wins**.

## Files changed (this fix)

### `mn fmt` (AC7)
- `host/src/fmt/format.ts` (new) — `formatSource`: read → `printAll`
- `host/src/cli/fmt.ts` (new) — `menard fmt <file.mnd…>`
- `host/src/cli/menard.ts`, `host/src/cli/args.ts` — wire `fmt` + `--help`
- `src/fmt/format.mnd` (new) — Menard twin (`format-source` → `print-form-all`)
- `src/mn.mnd` — `fmt` mode, help text, multi-file rewrite
- `tests/tool/fmt.test.ts` (new) — AC7: spaces `1  +  2` → `1 + 2`; leaves `n+1`;
  host CLI + native `./mn fmt` when present; AST preserved
- `tests/unit/cli/help.test.ts` — command list includes `fmt`
- `docs/syntax.md` §1.3 — note that `mn fmt` spaces ops and preserves idents

### Still in tree from the prior attempt (unchanged this pass)
Heuristic, typer help, glued `==`/`!=` lex help, diagnostic plumbing, AC5 `--help`,
AC6 docs for diagnostics/errors/guide, printer round-trip tests.

## Acceptance criteria

- **AC1–AC6:** Met by the prior attempt; still green under the narrow tests below.
- **AC7:** Met. `menard fmt` / `mn fmt` rewrite via the reader printer: real binary
  ops get one space on each side; identifier bytes such as `n+1` are not rewritten.
  Locked by `tests/tool/fmt.test.ts` (host + native).

## Plan disagreement

The plan said “AC7 = printer contract tests only; full `mn fmt` stays TOOL-01.”
AC7 text and the review gap require a `mn fmt` command. This pass ships the LANG-09
slice of TOOL-01 (format rewrite for op spacing / ident preserve). Full TOOL-01
remainders are still out of scope: `--check` + unified diff, comment preservation,
`make fmt-check`, formatting.md, mass-format of the repo, CI.

## Checks run (narrow)

- `bun test tests/tool/fmt.test.ts tests/unit/cli/help.test.ts`
- `bun test tests/unit/type/operator-spacing.test.ts tests/unit/diagnostic/operator-spacing.test.ts tests/unit/reader/surface.test.ts tests/unit/reader/roundtrip.test.ts`
- `make typecheck`
- `make mn` (rebuild so native `./mn fmt` / `--help` match sources)

## Notes

- No commit/stage/push (driver owns the git boundary).
- Did not run `make test` / `make ci` / `./mn test` / `make check-fixed-point`.
