# TOOL-02 — agent summary (retry)

## What failed last time

Independent review closed AC1 and flagged collateral gaps:

1. `project.mnd` project line implemented but never tested
2. Review-scope build date missing from `--version`
3. `MENARD_VERSION` defined in the Makefile but unused by recipes
4. `llvmVersion` / `probe-llvm-version` aliased `clang --version`
5. Branch was behind `main`, so the working tree tore down TOOL-01 (`fmt --check`, `docs/formatting.md`, CI `fmt-check`)

## Fixes

**TOOL-01 preserved.** Fast-forwarded onto `origin/main` (TOOL-01 `#92`) and re-applied TOOL-02 on top; merge conflicts resolved to keep both `fmt --check`/`--stdin` and `--version`/`--print-toolchain`. Diff vs `origin/main` is TOOL-02 only.

**AC1 project line tested.** `tests/unit/cli/version.test.ts` creates a temp dir under `build/` with `package "acme" @ "9.8.7"` and asserts `project acme 9.8.7` for host and native; default cwd asserts no `project` line.

**Build date.** Both hosts print `built YYYY-MM-DD` from `git log -1 --format=%cs` (review scope). Shape regex covers it.

**Distinct LLVM probe.** Prefer `llvm-config --version` (PATH, then beside `cc`); clang `--version` only as last resort. Locally: `clang 21.0.0` vs `llvm 23.1.4`.

**`MENARD_VERSION` used by recipes.** `mn: VERSION` and `check-fixed-point: VERSION` echo `menard $(MENARD_VERSION)` while building/installing; still one source (`VERSION` file). Host and native continue to read that file at runtime.

## Files changed

| Path | Role |
| --- | --- |
| `VERSION` | Sole Menard semver (`0.0.0`) |
| `Makefile` | `MENARD_VERSION := $(shell cat VERSION)`; used by `mn` / `check-fixed-point` |
| `src/mn.mnd` | Flags, printers, llvm-config probe, build date, project walk-up; early `main` branches (kept TOOL-01 fmt flags) |
| `host/src/cli/version.ts` | VERSION walk-up, git sha/dirty/date, project line, report |
| `host/src/cli/toolchain.ts` | chosen-*, openssl, llvm-config probe, toolchain report |
| `host/src/cli/menard.ts` / `args.ts` | Early `--version` / `--print-toolchain`; help lists them; TOOL-01 fmt usage kept |
| `tests/unit/cli/version.test.ts` | Shape + exit 0 + project.mnd fixture (host + native) |
| `README.md`, `docs/guide.md`, `docs/menard-spec.md` | Document flags, build date, VERSION / `MENARD_VERSION` |

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | met | `--version` shape + project line fixture; exit 0 |
| AC2 | met | toolchain labels + exit 0 |
| AC3 | met | `help.test.ts` still green; top-level help names new flags |
| AC4 | met | single `VERSION`; Make uses `MENARD_VERSION`; both hosts read the file |
| AC5 | met | README, guide `## mn`, spec §3.4/§6 driver lines |
| AC6 | met | `version.test.ts` shape (not exact commit) + exits |
| AC7 | met | host always; native `skipIf(!hasMn)`; shared regexes |

## Review gaps → satisfied

- project.mnd tested (host + native)
- `built YYYY-MM-DD` on both hosts
- `MENARD_VERSION` referenced by `mn` and `check-fixed-point` recipes
- LLVM via `llvm-config`, not a clang alias
- TOOL-01 intact on branch (up to date with `origin/main`)

## Verification (narrow)

- `cd host && bun test ../tests/unit/cli/version.test.ts ../tests/unit/cli/help.test.ts` — 12 pass
- `make typecheck` — ok
- `make` — rebuilt `./mn` (prints `menard 0.0.0: compiling driver` / `-> ./mn`)

## Did not

- Commit, stage, push, or open a PR
- Run full suite / bootstrap / fixed-point (driver owns the gate)
