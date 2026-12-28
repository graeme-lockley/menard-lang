# Contributing to Menard

Thanks for helping build Menard. Start with the
[architecture map](docs/architecture.md) for how the three implementations fit
together, the one-page [language reference](docs/reference.md) for syntax and
the top stdlib functions, and [AGENTS.md](AGENTS.md) for the commands and
common traps. Tooling is described in [docs/tooling.md](docs/tooling.md), and
the normative language rules are in [docs/menard-spec.md](docs/menard-spec.md).

## Prerequisites

- Bun 1.4.2 ([bun.sh](https://bun.sh)); the version pinned in
  `host/package.json` and in CI's host matrix.
- clang 23 / LLVM 23: the project is developed against Homebrew clang 23 on
  arm64 macOS, and CI uses clang on Ubuntu; LLVM 17 or newer is the stated
  minimum.
- GNU Make.
- OpenSSL 3 for the native TLS seam.
- Supported development hosts: macOS arm64 (Apple Silicon) and Linux x86_64.

## Setup and bootstrap

Install the host dependencies and make sure the checked-in compiler builds
from source. Nothing prebuilt is committed:

```bash
cd host && bun install --frozen-lockfile && cd ..
make
make bootstrap
```

`make` bootstraps `./mn` with the TypeScript reference interpreter and links
it with clang. `make bootstrap` runs the full stage0→stage1→stage2 chain and
the fixed-point gate. Both read the semver string from `VERSION`.

## Test matrix

Run focused tests while working and the wider matrix before handing off. The
CI job column says which job in `.github/workflows/ci.yml` covers each command;
commands not run in CI are read-only checks verified against the live
`Makefile` and CLI.

| Command | What it verifies | CI job or coverage |
| --- | --- | --- |
| `make typecheck` | Full TypeScript typecheck of the host | CI `host` job, Typecheck step |
| `make test` | Host unit, corpus, fuzz, semantic, negative, and language tests | CI `host` job, Test step |
| `make fmt-check` | Canonical formatting over `src/`, `stdlib/`, `examples/`, `tests/` | CI `host` job, Format check step |
| `make decisions-nav-check` | `docs/decisions.md` navigation agrees with its entries | CI `host` job, Decisions journal navigation step |
| `make memory-checks` | Collector bound and `StringBuffer` reclaim | CI `host` job, Memory checks step |
| `make docs-check` | Docs links, sync, and snippets through the host CLI, with no `./mn` | CI `host` job, Docs checks step |
| `make bootstrap` | Interpreter, stage0, stage1, stage2, and the fixed point | CI `bootstrap` job, Bootstrap fixed point step |
| `make check-fixed-point` | Fixed-point gate including `bc0 == bc1` and `stage1 == stage2` | CI `bootstrap` job runs it through `make bootstrap`; useful locally |
| `./mn test --verbose --timeout 60000 --seed 0` | Native `@test` lines over the colocated `*.test.mnd` suite; `make native-test` runs the same command | CI `bootstrap` job, Native Menard tests step |
| `bun run host/src/cli/menard.ts check <file>` | Host CLI typecheck of one file | Local CLI check against the live host help |
| `bun run host/src/cli/menard.ts run <file>` | Host CLI compile and run of one file | Local CLI check against the live host help |
| `bun run host/src/cli/menard.ts fmt <file>` | Host CLI formatter for one file | Local CLI check against the live host help |
| `bun run host/src/cli/menard.ts run src/tools/docs.mnd -- stdlib` | Stdlib doc comments and `@test` doctests | Local tool check against its Usage line |
| `./mn test <file>` | Native `@test` lines in one named file | Local CLI check against `src/mn.mnd` known modes; CI runs the native-test command above |

## Formatting and commits

The **last step before a commit** that touches `.mnd` files is to format them
with the host CLI (`bun run host/src/cli/menard.ts fmt <file>`) and verify with
`make fmt-check`. Canonical style is in
[docs/formatting.md](docs/formatting.md).

Commits use [Conventional Commits](https://www.conventionalcommits.org/)
(`type(scope): why`), matching the existing repository history. Card commits
carry a `Card: <guid>` footer; use `Closes #<issue>` when the commit closes an
issue. See [.ai-harness/README.md](.ai-harness/README.md) for the board and
card workflow, and [docs/decisions.md](docs/decisions.md) for why the language
is shaped the way it is.

## Fixed-point requirement

The bootstrap gate is a hard requirement. The interpreter runs `src/mn.mnd`
and emits `bc0`; stage1 (linked from `bc0`) emits `bc1`; the gate requires
`bc0 == bc1` and `stage1 == stage2`. Both stages must produce byte-identical
bitcode and an identical executable. If your change intentionally changes
emitted bytes, record the reason in a dated entry in
[docs/decisions.md](docs/decisions.md) and update the relevant vectors or
corpus proofs; do not hand-edit generated bitcode.

Run `make check-fixed-point` when `src/` changes, before handing off. The gate
proves agreement and determinism, not correctness: a deterministic bug can
make stage0 and stage1 agree on the wrong bitcode, which is why the corpus
oracle and semantic fixtures matter. See
[docs/architecture.md](docs/architecture.md#determinism-obligations) and
[docs/menard-spec.md §2.14](docs/menard-spec.md#214-what-the-bootstrap-gate-proves-and-what-it-does-not).

## Changing the language

Changing the language checklist:
[the changing-the-language checklist](AGENTS.md#changing-the-language)
([AGENTS.md#changing-the-language](AGENTS.md#changing-the-language)).
Do not copy the steps into this guide; the [architecture
map](docs/architecture.md) explains the seams, and the checklist in
[AGENTS.md](AGENTS.md#changing-the-language) is the source of truth. Runtime
ABI details are in [docs/runtime-abi.md](docs/runtime-abi.md).

## Adding a negative fixture

Negative fixtures live in `tests/negative/` and are excluded from `make
fmt-check`. To add one:

1. Add the smallest failing program as `tests/negative/<name>.mnd` — for
   example `tests/negative/bad-nullary-call.mnd`.
2. Add a focused host test under the matching `tests/unit/` directory, such
   as `tests/unit/type/nullary-call.test.ts`. Use `diagnose` from
   `host/src/interp/index.ts` and assert the stable `E_*`/`W_*` code, span,
   message, and `help:` text.
3. Check that both front ends agree with the structured diagnostic. The
   machine-readable output is one JSON object on stdout:

```bash
bun run host/src/cli/menard.ts check --json tests/negative/bad-nullary-call.mnd
./mn check --json tests/negative/bad-nullary-call.mnd
```

Fixture names should describe the rule, and the test should fail for the right
reason rather than only checking the exit status.

## Adding a stdlib function with a doctest

Standard-library modules live in `stdlib/`. Add a `pub let` with a contiguous
`;` doc comment immediately above the definition (no blank line in between):
the first line is the summary, and every published function needs at least one
`; @test` line giving an expression and expected value. Native-only APIs use
the reserved `; @test-native` marker instead. The worked example is the
`from-str` doc block in `stdlib/int.mnd`.

Document the function in [docs/stdlib.md](docs/stdlib.md), then check the doc
comments and run the file's tests:

```bash
bun run host/src/cli/menard.ts run src/tools/docs.mnd -- stdlib
./mn test stdlib/int.mnd
```

The docs tool's Usage line documents the first command. `make docs-check`
also runs the docs test suite without requiring a built `./mn`.

## Where to ask

Open an issue on the [Menard repository](https://github.com/graemelockley/menard-lang/issues)
for questions and bug reports. For work tracking and card conventions, read
[.ai-harness/README.md](.ai-harness/README.md).

Please do **not** open a public issue for an unfixed security defect: follow
[SECURITY.md](SECURITY.md) and use GitHub private vulnerability reporting.
The standing threat model is in [docs/security.md](docs/security.md).

More reading: [architecture map](docs/architecture.md), [AGENTS.md](AGENTS.md),
[language reference](docs/reference.md), [tooling](docs/tooling.md),
[specification](docs/menard-spec.md), [decisions](docs/decisions.md), and
[runtime ABI](docs/runtime-abi.md).
