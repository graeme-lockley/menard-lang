# TOOL-01 — agent summary (gate fix)

## What failed

`make ci` reported 6 failures after the first TOOL-01 pass:

1. `desugar > |> appends the left value as the last argument` — printer oracle
2. `strings > an escaped newline round-trips…` / `raw non-UTF-8 bytes` — `quoteStr` / `encode`
3. Build D task interpreter + native GC stress — corrupted `Task.Task Int` → `null Int`
4. Build F native HTTP hygiene — same `null Int` corruption in `tests/http/hygiene.mnd`

## Root causes

1. **`printType` / `print-type` treated a projected type constructor as JS/`None` null.**  
   AST for `Task.Task Int` is `( (project Task Task) Int )`. Host used `` `${txt(head)} ${args}` ``, and `txt` on a non-sym head is `null`, which stringifies to the identifier `null`. Menard fell through to `print-atom` on the whole node. The one-time format rewrite then wrote `-> null Int` into task/http fixtures and broke those programs.

2. **`quoteStr` + UTF-8 `encode` broke Str round-trips and then, when reverted too far, broke fmt.**  
   Escaping non-UTF-8 as `\u{…}` and UTF-8-encoding the print buffer broke the atoms tests. Full raw-show (only `\`/`"`) reintroduced raw `\r`/`\n` into formatted sources, so `hygiene.mnd` gained CR bytes and `fmt-check` rejected the file / rewrote `"\n"` literals into multi-line strings.

3. **Projected callees print as `List.filter(...)`** (intentional for AC / `Module.func(args)`). Desugar golden strings still expected `(List.filter)(...)`.

## Fixes

| Area | Change |
| --- | --- |
| `host/src/reader/print.ts` | `printType`: print project constructors as `Task.Task`; never stringify JS `null`. `quoteStr`: escape `\n`/`\r`/`\t` + `\`/`"`; leave other bytes literal. `encode`: latin1 again. |
| `src/reader/print.mnd` | Same `print-type` project-app path; matching `quote-bytes` escapes. |
| `host/src/fmt/trivia.ts` | Comment/shebang text via latin1 so bytes round-trip with latin1 encode. |
| Fixtures | Re-format `tests/task/basic.mnd` and `tests/http/hygiene.mnd` from main with the fixed printer (`Task.Task Int`, no CR). |
| Oracles | Host + Menard desugar pipe expectations updated to `List.filter(...)` form. Atoms newline test expects `\n` escape from the AST printer (value `show` stays raw in `derive.ts`). |

## How each failing check is satisfied

| Check | Evidence |
| --- | --- |
| Desugar `\|>` | `bun test ../tests/unit/desugar/desugar.test.ts` — pass; Menard twin expectations aligned. |
| Strings atoms | `bun test ../tests/unit/reader/atoms.test.ts` — pass (newline escaped; non-UTF-8 raw). |
| Task interpreter / native | `bun test ../tests/task/task.test.ts -t "interpreter: Task spawn"` and `-t "native: Task API"` — pass. |
| HTTP hygiene native | `bun test ../tests/http/http.test.ts -t "native: HTTP hygiene"` — pass. |
| `make fmt-check` | Exit 0 after the printer + fixture fixes. |

## AC status (unchanged intent)

TOOL-01 surface (fmt / `--check` / trivia / docs / CI `fmt-check` / goldens) remains as planned; this pass only repairs printer regressions that the formatting commit exposed. No commit/push (driver owns git).
