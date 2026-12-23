# TOOL-01 — `mn fmt` and `mn fmt --check`

## Scope

Starting point: LANG-09 already shipped a thin read→print `mn fmt` ([`src/fmt/format.mnd`](src/fmt/format.mnd), [`host/src/fmt/format.ts`](host/src/fmt/format.ts), [`src/mn.mnd`](src/mn.mnd) `run-fmt`, [`host/src/cli/fmt.ts`](host/src/cli/fmt.ts), [`tests/tool/fmt.test.ts`](tests/tool/fmt.test.ts)). It spaces AST ops and leaves identifier bytes alone, but **drops every comment/shebang/`@test`/`#source` line** because the lexer skips them. That is the gap this item closes.

| File | Change |
| --- | --- |
| [`src/fmt/trivia.mnd`](src/fmt/trivia.mnd) (new) + host twin | Scan source for shebang, full-line `;…` comments (incl. `@test`/`@module`/docs/`#source`), and blank-line runs, each with byte offsets. Reject any `\r` (CRLF). |
| [`src/fmt/attach.mnd`](src/fmt/attach.mnd) (new) + host twin | Walk the AST in source order by span; attach each trivia item as **leading** on the next node whose `span.start` is ≥ trivia end (covers top-level and nested stmts/arms). Leftover trivia after the last node is file trailing. |
| [`src/fmt/emit.mnd`](src/fmt/emit.mnd) (new) + host twin | Comment-aware emitter: before each node, print its leading trivia at the current indent (preserve comment text bytes; re-indent only the leading whitespace before `;`); then delegate layout to [`src/reader/print.mnd`](src/reader/print.mnd). Apply blank-line policy between top-level forms (imports tight; one blank between other forms; preserve a blank run that was only comments’ separators when docs require it). |
| [`src/fmt/diff.mnd`](src/fmt/diff.mnd) (new) + host twin | Unified diff (`---`/`+++`/`@@`) of original vs formatted, line-oriented. |
| [`src/fmt/format.mnd`](src/fmt/format.mnd) + [`host/src/fmt/format.ts`](host/src/fmt/format.ts) | `format-source`: CRLF reject → `read-all` → attach trivia → emit. Idempotent by construction (emit is deterministic). |
| [`src/reader/print.mnd`](src/reader/print.mnd) + [`host/src/reader/print.ts`](host/src/reader/print.ts) | Gap-fill only: ensure `?` spacing, `defer` one-line, bare nullary (`None` not `None()` — already at print-pat/`is-upper-name`), payload/record calls, and a `"??"` binary-op arm (spaces like other ops) so AC7 is ready when LANG-06 lands. Never emit `None()`. |
| [`src/mn.mnd`](src/mn.mnd) | Add `--check` and `--stdin` to `mn-flags`; extend `run-fmt`/`help-fmt`: rewrite files, or `--check` (diff on stderr, exit 1 on mismatch / 0 when clean), or `--stdin` (read FD 0, write formatted on stdout; with `--check`, diff stdin vs formatted). |
| [`host/src/cli/fmt.ts`](host/src/cli/fmt.ts) + [`host/src/cli/args.ts`](host/src/cli/args.ts) / [`menard.ts`](host/src/cli/menard.ts) | Same CLI contract on the host path. |
| [`Makefile`](Makefile) | `fmt-check`: run host `menard fmt --check` over all `.mnd` under `src/`, `stdlib/`, `examples/`, `tests/` (works in the host CI job without bootstrap). Wire into `make ci`. |
| [`.github/workflows/ci.yml`](.github/workflows/ci.yml) | Host job step: `make fmt-check`. |
| [`docs/formatting.md`](docs/formatting.md) (new) | Canonical style: 2-space indent; arm alignment; block braces; exactly one space around AST binary ops; import packing; blank lines; **no column wrap** (hang call args only when an arg’s print already needs a newline / is laid-out); `@test` stays a `; @test` comment line above the form. |
| [`docs/syntax.md`](docs/syntax.md) | Short pointer from §1.3 / a new “Formatting” stub to `docs/formatting.md`. |
| [`docs/tooling.md`](docs/tooling.md) (new), [`docs/guide.md`](docs/guide.md), [`README.md`](README.md), [`AGENTS.md`](AGENTS.md) | Document `mn fmt` / `mn fmt --check`; AGENTS makes `mn fmt` (or `mn fmt --check` on touched files) the **last step before a commit**. |
| [`tests/tool/fmt.test.ts`](tests/tool/fmt.test.ts) | Expand goldens per AC9; keep native `./mn` cases behind `describe.skipIf(!hasMn)`. |
| Repo `.mnd` trees | One-time formatting commit after the tool is green so `make fmt-check` passes. |

**Style doc choice:** new [`docs/formatting.md`](docs/formatting.md) (not a long section inside syntax.md).

**Comment strategy (committed):** do not put comments into the semantic AST. Trivia sidecar + span attachment + emit wrapper. End-of-line comments on a code line are out of corpus practice; if present, treat the whole line as non-trivia and leave that line’s code to the printer (comment on that line is dropped only if it shared a code line — document that full-line comments are the supported form; goldens cover full-line only).

## Acceptance criteria → evidence

| AC | Change | Evidence (file:test) | Command |
| --- | --- | --- | --- |
| AC1 | `fmt` rewrites; `--check` prints unified diff on stderr, exit 1/0 | `tests/tool/fmt.test.ts`: check-dirty / check-clean CLI cases | `cd host && bun test ../tests/tool/fmt.test.ts` |
| AC2 | Format trees once; `make fmt-check` lists the four roots | `Makefile` `fmt-check`; post-format tree clean | `make fmt-check` |
| AC3 | `format(format(x)) == format(x)` | `tests/tool/fmt.test.ts`: idempotence golden + corpus walk helper | `cd host && bun test ../tests/tool/fmt.test.ts` |
| AC4 | `astEqual(read(x), read(fmt(x)))` for fixtures; formatting commit leaves suite/fixed-point green | `tests/tool/fmt.test.ts`: AST-preservation cases (existing + extended) | `cd host && bun test ../tests/tool/fmt.test.ts` |
| AC5 | Trivia attach+emit keeps `; @test`, `; @module`, doc comments, shebang, `; #source` | `tests/tool/fmt.test.ts`: comments / shebang / `#source` goldens | `cd host && bun test ../tests/tool/fmt.test.ts` |
| AC6 | Write `docs/formatting.md`; link from `docs/syntax.md` | Doc files present with listed topics | `test -f docs/formatting.md && rg -n 'indent\|@test\|line length\|imports' docs/formatting.md` |
| AC7 | Printer/fmt cover `?`, `??` (op arm), `defer`, bare/payload ctors, records; never `None()` | `tests/tool/fmt.test.ts`: surface goldens; `??` via print on synthetic AST if lexer lacks `??` | `cd host && bun test ../tests/tool/fmt.test.ts` |
| AC8 | Ident bytes untouched; AST ops get one space each side | Existing AC7 tests kept + extended | `cd host && bun test ../tests/tool/fmt.test.ts` |
| AC9 | Goldens: layout forms, idempotence, comments, nested arms, match-in-call, long imports, CRLF reject, empty file | `tests/tool/fmt.test.ts` describe blocks named for each | `cd host && bun test ../tests/tool/fmt.test.ts` |
| AC10 | README, guide, tooling, AGENTS updated | Grep hits for `mn fmt` in those four files | `rg -n 'mn fmt' README.md docs/guide.md docs/tooling.md AGENTS.md` |
| AC11 | CI host job runs `make fmt-check` | `.github/workflows/ci.yml` step + Makefile | `rg -n 'fmt-check' Makefile .github/workflows/ci.yml` |

## Steps

1. **Trivia + CRLF** — implement `scan-trivia` / reject `\r` in Menard + host; unit-test empty file, shebang-only, comment-only, CRLF error.
2. **Attach + emit** — span-ordered attachment; emit wraps `print-form` / stmt printers; goldens for leading doc comments, `; @test`, `; #source`, nested `  ; …` between stmts.
3. **Widen `format-source`** — replace bare `print-form-all` with attach→emit; keep FormatError shape; twin host.
4. **Printer gap-fill** — confirm/fix bare nullary, `defer`, `?`; add `??` as spaced binary op in print; goldens so `None()` never appears.
5. **CLI `--check` / `--stdin`** — flags in `mn-flags` + host `parseFmtArgs`; unified diff on stderr; exit codes; help text.
6. **`tests/tool/fmt.test.ts`** — full AC9 golden matrix; idempotence; AST equality; CLI check/stdin; native skipIf.
7. **Docs** — `docs/formatting.md`, syntax pointer, create `docs/tooling.md`, update guide/README/AGENTS (fmt last before commit).
8. **`make fmt-check` + CI** — Makefile find/check over the four trees; add to `make ci` and the host workflow job.
9. **One-time format** — run formatter across `src/`, `stdlib/`, `examples/`, `tests/`; fix any emit bugs until `make fmt-check` is green; single formatting commit (no behaviour change beyond layout/trivia retention).

Each step leaves the tree buildable; do not land the formatting commit until steps 1–8 pass on the fmt tests.

## Agreement and regression

- Every new Menard fmt module has a host twin; CLI behaviour matches on `bun … menard.ts fmt` and `./mn fmt` (native cases in the same test file when `./mn` exists).
- Regression that would have caught the LANG-09-only hole: a golden with `; @test` + `let main…` that fails if comments are stripped, plus `fmt(fmt(x)) == fmt(x)`.
- AST preservation tests guard semantic drift; the formatting commit is validated by the driver’s normal gate (`make test` / fixed-point), not by this plan invoking the full suite.

## Out of scope

- LANG-06 semantics (`?` propagate / `??` default) — only printer/fmt readiness for the `??` glyph.
- LANG-14 one-line `match` in lambda (depends on this item; must keep fmt green later).
- LSP `textDocument/formatting` (TOOL-04).
- End-of-line comments sharing a code line; column-width wrapping; import sorting/rewriting; identifier renames; partial-file format ranges.
- Marking the backlog row done / opening the PR (implement + driver).
