---
name: menard-testing
description: >-
  Where Menard's proof lives and what counts as proof: corpus agreement, negative
  fixtures, @test lines, host tests, the fixed point. Use when planning or building
  any change to src/, host/, runtime/, stdlib/, tests/ or the docs that describe them.
---

# Testing Menard

There is one compiler, in `src/`, written in Menard, and a reference interpreter in `host/`
that runs it. Every observable behaviour has two implementations to keep in agreement, and the
bootstrap fixed point (`bc0 == bc1`) proves the compiler compiles itself. A change is proven
when a test that would fail against the old behaviour now passes, **in both**.

## Where each kind of proof goes

| Claim | Proof | Narrow command |
|---|---|---|
| A program means X, on both paths | A hermetic program with `main` under `tests/corpus/` (or `examples/`); `tests/corpus/oracle.test.ts` runs it on the interpreter and a stage0 binary and compares | `cd host && bun test ../tests/corpus/oracle.test.ts` |
| A library function behaves | A `; @test expr => value` line on the `pub let` in `stdlib/` (every new `pub let` needs a doc comment and one) | `./mn test stdlib/<module>.mnd` |
| A module's behaviour | A colocated `<name>.test.mnd` with `test "…" = …` lines | `./mn test <file>.test.mnd` |
| A program is rejected | A fixture under `tests/negative/` and a host test asserting the `E_*`/`W_*` code, span and `help:`; the host typer and `src/type/check.mnd` give the same code and message | `cd host && bun test ../tests/unit/type/<file>.test.ts` |
| CLI, diagnostics, formatter, interpreter internals | `tests/unit/<area>/`, `tests/tool/`, `tests/semantic/` (bun) | `cd host && bun test ../tests/<dir>/<file>.test.ts` |
| Concurrency, IO, net, HTTP | `tests/actor`, `task`, `supervisor`, `io`, `net`, `http`, … with their `.mnd` programs | the matching `bun test` file |
| Collector behaviour | `tests/gc-stress/`, `runtime/src/sb_gc_main.c` | `make memory-checks` (gate only) |
| A docs claim matches the code | A **sync test** comparing the doc to the live source (e.g. samples against `mn check --json`), never a one-off regeneration | the sync test's `bun test` file |

Run host tests from `host/` with the harness variables scrubbed:
`(. .ai-harness/gates/harness-env.sh; cd host && bun test ../tests/<dir>/<file>.test.ts)`.
`./mn` is built by `make` (about two minutes); rebuild it after changing `src/` before trusting
`./mn test`.

## Rules

- Tests ship in the same commit as the behaviour they prove.
- Change the interpreter and the compiler together, and prove agreement with a corpus program
  or a test that runs both. A native path fixed without the interpreter, or the reverse, is not
  done.
- Never weaken a check to get green: no skipped tests, no `@test true`, no loosened
  assertions, no fallback that hides a failure.
- Format every `.mnd` you touch before committing:
  `bun run host/src/cli/menard.ts fmt <files>` (`make fmt-check` is a gate).
- `make typecheck` after editing TypeScript.
- An intentional change to emitted bitcode or the bootstrap chain needs a dated entry in
  `docs/decisions.md`; the fixed point must still hold.
- New public API is deterministic: no address, insertion-order, clock or directory-order
  dependence in output.
- No new `extern` outside the modules the extern lint allows, no new implicit `PATH` lookup,
  no network at compile time.

## What is the gate's job

`make test`, `make ci`, `make memory-checks`, `./mn test` with no file, and
`make check-fixed-point` belong to the build column's gates. Run the narrow command for the
node you just built; do not re-run the suite "to be sure".
