# TOOL-01 fix — desugar print golden

## Cause

`make ci` failed on `desugar > arithmetic and comparisons expand to binary calls`:

- Expected (pre–TOOL-01 printer): nested comparison chains printed via `useCond` as `cond … | else → …`
- Received: nested `if` with hung then-branch

TOOL-01 AC4 / `docs/formatting.md` require the printer **never** rewrite `if` → `cond`. That change landed; the desugar unit golden still asserted the old `cond` spelling. Desugar itself was fine — only the print serialization of the nested-`if` AST was stale.

## Change

- `tests/unit/desugar/desugar.test.ts` — expect
  `if (1 < 2) ->\n  if (2 < 3) -> 3 < 4 | false | false`
  for `1 < 2 < 3 < 4`, matching the intentional nested-`if` printer (same structure the reader accepts).

No printer, formatter, or corpus edits.

## Gate failure → satisfied

| Check | Status |
| --- | --- |
| `desugar > arithmetic and comparisons expand to binary calls` | Updated golden; passes |
| AC4 nested `if` stays `if` (fmt suite) | Unchanged; still green |

## Narrow checks run

- `bun test ../tests/unit/desugar/desugar.test.ts ../tests/tool/fmt.test.ts` — 49 pass

## Not done (driver owns)

- No commit / stage / push / PR
- Did not run `make test`, `make ci`, `./mn test`, or `make check-fixed-point`
