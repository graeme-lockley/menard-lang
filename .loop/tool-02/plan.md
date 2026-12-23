# TOOL-02 — `--version`, `--help`, and `--print-toolchain`

## Scope

- [`VERSION`](VERSION) (new) — sole Menard semver string (start `0.0.0`). Not mirrored into `host/package.json` (that stays host-npm metadata).
- [`Makefile`](Makefile) — `MENARD_VERSION := $(shell cat VERSION)`; no third copy. `make` / `make bootstrap` both install `./mn` that reads the same file, so the printed semver matches.
- [`src/mn.mnd`](src/mn.mnd) — register `--version` / `--print-toolchain` in `mn-flags()`; early `main` branches (same pattern as `has-help`); printers that reuse `chosen-cc`, `chosen-runtime`, `chosen-bun`, `openssl-cflags`/`openssl-libs`, `clang-target-triple`, and `spawn-capture` probes.
- [`host/src/cli/version.ts`](host/src/cli/version.ts) (new) + [`host/src/cli/toolchain.ts`](host/src/cli/toolchain.ts) (new) — host-side formatters/probes with the same line labels/shape.
- [`host/src/cli/menard.ts`](host/src/cli/menard.ts) / [`host/src/cli/args.ts`](host/src/cli/args.ts) — early dispatch for `--version` / `--print-toolchain` beside existing `--help`.
- [`tests/unit/cli/version.test.ts`](tests/unit/cli/version.test.ts) (new) — shape + exit codes for host and native (`describe.skipIf(!hasMn)` like [`tests/unit/cli/help.test.ts`](tests/unit/cli/help.test.ts)).
- [`README.md`](README.md), [`docs/guide.md`](docs/guide.md) (`## mn`), [`docs/menard-spec.md`](docs/menard-spec.md) §3.4/§6 — document the flags; leave promised behaviour as present tense where the spec already names them.
- AC3 already implemented: keep [`tests/unit/cli/help.test.ts`](tests/unit/cli/help.test.ts); mention `--version` / `--print-toolchain` in top-level help text only.

**Version metadata design (AC4):** both hosts **read** root `VERSION` at runtime (walk-up from cwd, same idea as `runtime-from`). Git sha / dirty via `find-on-path("git")` + `spawn-capture` (`rev-parse --short HEAD`, `status --porcelain`). No generated `src/` file, so fixed-point emit stays a pure function of committed sources. Bun/clang/OpenSSL/LLVM/triple probed at runtime (not baked).

**`--version` lines (stdout, exit 0):**
```
menard <semver> (<sha>[, dirty])
[project <name> <ver>    # only if a walk-up finds project.mnd; none exist yet — skip]
bun <version>
clang <version>
openssl <version>
llvm <version>           # from clang --version / -print-target-triple family; satisfies spec §3.4 record
target <triple>
```

**`--print-toolchain` lines (stdout, exit 0):** `cc:` path from `chosen-cc`; `runtime include:` / `runtime lib:` under `chosen-runtime`; `bun:` from `chosen-bun`; `llvm:`; `openssl include:` / `openssl lib:` / `openssl:` version derived from the same discovery as link flags.

**`project.mnd`:** minimal walk-up + skip if absent. Full project model stays TOOL-09.

## Acceptance criteria → evidence

| AC | Change | Evidence (file:test) | Command |
| --- | --- | --- | --- |
| AC1 | Native/host `--version` printers; `VERSION` + probes | `tests/unit/cli/version.test.ts`: `--version` shape regex + exit 0 | `cd host && bun test ../tests/unit/cli/version.test.ts` |
| AC2 | Native/host `--print-toolchain` printers reusing chosen-* / openssl-* | `tests/unit/cli/version.test.ts`: toolchain labels + exit 0 | same |
| AC3 | Already done; ensure help lists new flags; no dispatch regression | `tests/unit/cli/help.test.ts`: help / check --help / --bogus | `cd host && bun test ../tests/unit/cli/help.test.ts` |
| AC4 | Single `VERSION`; Makefile `MENARD_VERSION`; no package.json / src duplicate | `tests/unit/cli/version.test.ts`: stdout contains `menard ${readFileSync(VERSION)}` for host and native when `./mn` exists | same |
| AC5 | README + guide `mn` + spec §3.4/§6 wording matches behaviour | Docs edited; no automated assert beyond manual read in implement session | — (docs); gate via version/help tests for behaviour |
| AC6 | New unit file asserts shape (not exact commit) and exits | `tests/unit/cli/version.test.ts` | `cd host && bun test ../tests/unit/cli/version.test.ts` |
| AC7 | Host early path same shape as native | `tests/unit/cli/version.test.ts`: host always; native `skipIf(!hasMn)`; shared regexes | same |

## Steps

1. Add root `VERSION` (`0.0.0`) and wire `MENARD_VERSION` in the Makefile from that file only.
2. Implement shared output helpers on the host (`version.ts` / `toolchain.ts`) and early argv handling in `menard.ts` / `args.ts`.
3. In `src/mn.mnd`, add flags, `print-version` / `print-toolchain`, probe helpers (`bun --version`, `cc --version`, openssl version via `cc -E`/`openssl version` or parsed from discovered prefix), and `main` branches before positional dispatch.
4. Add `tests/unit/cli/version.test.ts` (host + optional native) covering AC1/AC2/AC4/AC6/AC7.
5. Update README, guide `## mn`, and confirm spec §3.4/§6 references; extend top-level help strings to name the two flags.
6. Rebuild `./mn` once so native skipIf cases can run locally (`make` is enough; no full bootstrap required for the item tests).

## Agreement and regression

- Interpreter and native agree by sharing line labels and the same `VERSION` file; `version.test.ts` runs both with identical regexes (sha is `"[0-9a-f]+"`, optional `, dirty`).
- Regression that would have caught the bug: `bun … menard.ts --version` / `./mn --version` exiting 0 with a `menard <semver> (` line instead of falling through to `usage()` (exit 2).

## Out of scope

- TOOL-09 `project.mnd` schema / `mn new` (only optional line when a file exists).
- OTH-09 release tags, install scripts, pinned release semver bumps beyond the `VERSION` file.
- OTH-07 portability matrix / removing absolute cc defaults.
- TOOL-14 completions / man page.
- Full-suite or `make bootstrap` as a plan gate (driver owns that).
