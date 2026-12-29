# Menard

A small, statically typed language with closures, pattern matching, and a precise garbage collector. Programs compile to LLVM bitcode. The compiler is written in Menard.

The one-page syntax and library cheat sheet is [docs/reference.md](docs/reference.md). Exact build/test commands, traps, a repo map and the language-change checklist are in [AGENTS.md](AGENTS.md); contribution pointers are in [CONTRIBUTING.md](CONTRIBUTING.md).

```
import std/int as Int
import std/list as List
import std/string as String

pub let add(input: Str) -> Int {
  let tokens =
    if (input == "") -> [] | String.split-using([",", "\n"], input)

  tokens |> List.filter-map(Int.from-str) |> List.filter(fn (n) = n <= 1000) |> List.sum()
}
```

Tokens that are not integers are dropped by `List.filter-map(Int.from-str, ...)`:
`Int.from-str` returns `None` for them, so they do not contribute to the sum. Use
`Int.from-str(token) ?? 0` only where an invalid token should become zero instead.

The full string calculator, with custom separators and a `Result` of every negative, is [examples/sc.mnd](examples/sc.mnd). Run its tests with `mn test examples/sc.mnd`.

## Status

Menard is **alpha**. The core language and the `@stable` standard-library modules are
stable in name and behaviour; `@experimental` modules (including the native-only
`std/net`, `std/http` and `std/rest`) may change; and the compiler and CLI surface are
pre-1.0.

The current version is `0.0.0` (release line `0.6.0`), read from [VERSION](VERSION).
Menard is released under the [MIT Licence](LICENSE).

Supported platforms are macOS arm64 and Linux x86_64. Windows is unsupported. OpenSSL
is required for `std/net` TLS and `std/http`.

## Quickstart

Prerequisites: [Bun](https://bun.sh) 1.4.2, Make, clang (LLVM 17 or newer), and OpenSSL.

```bash
(cd host && bun install --frozen-lockfile)
make
./mn run examples/loop-sum.mnd
./mn test examples/sc.mnd
./mn fmt --check examples/sc.mnd
./mn doc --static out
```

`make` compiles `src/mn.mnd` into `./mn` after the host dependencies are installed.
`mn fmt --check` requires file arguments; use `make fmt-check` to check the whole
`src/`, `stdlib/`, `examples/` and `tests/` trees. `./mn doc --static out` writes the
deterministic documentation site to `out`.

## Why Menard

- **Determinism.** The fixed-point bootstrap compiles the compiler with itself and
  checks byte-identical bitcode (`bc0 == bc1`); the reference interpreter is the oracle
  for program meaning.
- **Self-hosting.** There is one compiler, written in Menard in `src/`.
- **Native output.** Programs compile to LLVM bitcode and link into native binaries.
- **Doctests.** `@test` lines live beside the code they check and run with `mn test`.
- **Cleanup with `defer`.** Block-scoped `defer` is LIFO on normal exit, `return`,
  `recur` and cancellation (not on `panic` or `exit`).
- **Typed actors.** Concurrency is built on typed actors and bounded mailboxes.

Read the [one-page reference](docs/reference.md), the [guide](docs/guide.md), the
[specification](docs/menard-spec.md), and the [architecture map](docs/architecture.md).

## The language

- **Values and functions.** Immutable by default. `|>` fills the last argument of a call, so `xs |> List.map(f)` is `List.map(f, xs)`. `?` propagates a missing `Maybe` or failed `Result` from a matching function, and `??` supplies the fallback: `xs |> List.head() ?? 0`.
- **Control.** `cond` lays tests out. `if` is an inline value. `match` is exhaustive. `loop` and `recur` are the loop. There are no exceptions: failure is a `Result`.
- **Types.** `Int`, `Float`, `Bool`, `Char`, `Str`, records, and variants. Type parameters are written at the definition (`map[a, b]`) and filled in at the use. No inference, no macros.
- **Modules.** One file is one module. `import std/list as List` qualifies the exports. `pub` publishes a name; everything else is private.
- **The library.** Lists, maps, strings, characters, maybe, and result, in [docs/stdlib.md](docs/stdlib.md). Files, processes, and the console sit beside them.

The guide is [docs/guide.md](docs/guide.md). The syntax reference is [docs/syntax.md](docs/syntax.md). Formatting is [docs/formatting.md](docs/formatting.md). Tooling is [docs/tooling.md](docs/tooling.md). Error codes are [docs/errors.md](docs/errors.md). The rules are [docs/menard-spec.md](docs/menard-spec.md).

## Commands

`mn run` compiles and runs a program. `mn test` runs the `@test` lines in a module.
`mn eval <file.mnd> <expr>` evaluates one expression in a module context, and
`mn repl [<file.mnd>]` opens the Menard-native REPL with `:type`, `:help`, `:load`,
`:history`, `:quit` and persistent history; both are documented in the
[guide](docs/guide.md#evaluating-and-the-repl) and
[tooling docs](docs/tooling.md#mn-eval-and-mn-repl). `mn doc` serves the module
documentation on loopback (`mn doc --port 0 --no-open`), writes a deterministic static
site (`mn doc --static <dir>`), and checks doc comments (`mn doc --check`); flags, the
browser UI, static deployment and watch reload are in the
[tooling docs](docs/tooling.md#mn-doc).

| Command | What it does |
| --- | --- |
| `mn check` | Typecheck a module |
| `mn emit` | Emit LLVM bitcode for a module |
| `mn build` | Compile a module to a native binary |
| `mn run` | Compile and run a module |
| `mn test` | Run colocated `*.test.mnd` suites |
| `mn inter` | Interpret a module on the host |
| `mn fmt` | Format source; `--check` fails with a diff on drift |
| `mn doc` | Serve docs, write a static site, or check doc comments |
| `mn eval` | Evaluate one expression in a module context |
| `mn repl` | Start the Menard-native REPL |
| `mn --version` | Report the compiler, toolchain and target versions |
| `mn --print-toolchain` | Report the cc, runtime, Bun, LLVM and OpenSSL it will use |
| `mn --help` | List commands and global flags |

## The compiler

There is one compiler, in `src/`, written in Menard. A reference interpreter in TypeScript runs that source. The bitcode it emits is linked into a native `mn`, and that binary compiles the same source again. The two bitcode files are byte-identical: `bc0 == bc1`. The interpreter is also the oracle for whether a program means what it should. The gate shows that the two executions agree. The oracle shows that they are right.

`make bootstrap` builds that chain from a clean checkout. Nothing prebuilt is committed.

## Build

Prerequisites are listed in [Quickstart](#quickstart).

```bash
cd host && bun install --frozen-lockfile && cd ..
make                 # compile src/mn.mnd → ./mn
make test            # host unit, corpus, fuzz, semantic, and negative tests
make memory-checks   # collector bound and StringBuffer reclaim
make typecheck       # tsc --noEmit
make fmt-check       # mn fmt --check over src/, stdlib/, examples/, tests/
make decisions-nav-check  # docs/decisions.md navigation agrees with its entries
make stability-lint  # stdlib tier markers, docs sync, and no user @internal imports
make native-test     # ./mn test --verbose --timeout 60000 --seed 0
make bootstrap       # interpreter, stage0, stage1, stage2, and the fixed point
```

The `bun install` line is not optional: `make ci` typechecks against
`host/node_modules`, which is gitignored, so a fresh clone has none. `make
typecheck` says so and names the command when the types are missing.

Every stdlib module declares one stability tier in its header: `@stable`
promises its signature and behaviour, `@experimental` may change, and
`@internal` has no promise and cannot be imported from user code. `make
stability-lint` checks those markers against [docs/stdlib.md](docs/stdlib.md)
and the specification, and refuses `@internal` imports outside the compiler,
stdlib and tests. `std/net`, `std/http` and `std/rest` are native-only; under
`mn inter` their result operations return `Err(Unsupported)`.

```bash
./mn run examples/sc.mnd
./mn run examples/sc.mnd -- a b          # arguments after --
./mn examples/sc.mnd a b                 # a file path runs it; every following word is an argument
./mn build examples/loop-sum.mnd -o out
./mn test examples/sc.mnd
./mn test --show-output
./mn inter examples/sc.mnd               # reference interpreter
./mn inter examples/sc.mnd --show-result
./mn eval examples/sc.mnd 'add("1,2")'   # evaluate one expression in the module context
./mn repl examples/sc.mnd                # Menard-native REPL; :help lists commands
./mn doc --port 0 --no-open              # serve the documentation site on loopback
./mn doc --static site                   # write the deterministic static site
./mn doc --check                         # check doc comments and docs/stdlib.md rows
./mn fmt examples/sc.mnd                 # rewrite in canonical style
./mn fmt --check examples/sc.mnd         # exit 1 with a diff if dirty
./mn --version                           # Menard semver, git sha, build date, bun/clang/openssl/llvm, target
./mn --print-toolchain                   # cc, runtime include/lib, bun, llvm, openssl paths
./mn --help
```

`make` bootstraps `./mn` with the interpreter and links it with clang. After that, `build` and `run` emit bitcode in process and spawn the recorded `cc`. Override the linker with `CC` or `MENARD_CC`, and the bootstrap host with `MENARD_BUN`. The semver string lives in the root `VERSION` file (`MENARD_VERSION` in the Makefile); both `make` and `make bootstrap` install a driver that reads that same file.

The host CLI is still there for the interpreter alone:

```bash
bun run host/src/cli/menard.ts check path/to/file.mnd
bun run host/src/cli/menard.ts run path/to/file.mnd
bun run host/src/cli/menard.ts --version
bun run host/src/cli/menard.ts --print-toolchain
```

Exit codes: `0` ok, `1` a program error or panic, `2` usage or an I/O fault.

## Work tracking

Every work item is a card on the [ai-harness](https://github.com/graeme-lockley/ai-harness) `build` board, and the card's column is its status: plan, human release, build, review, PR and land, with the repo's definition of done as the build gates. The board, its prompts and gates are in [.ai-harness/](.ai-harness/README.md). The [Build F review](docs/reviews/2026-10-24-build-f.md) is the specification and the acceptance criteria; it is a point-in-time document and is deliberately not the tracker. GitHub issues are the public work items; a card names its issue and closes it on landing.

## Licence

Menard is released under the [MIT Licence](LICENSE).

## Security

Vulnerability reporting and the threat model are in [SECURITY.md](SECURITY.md).
Unsafe-boundary detail (TLS, HTTP, FFI) is in [docs/security.md](docs/security.md).

## Layout

| Path | What it is |
| --- | --- |
| [SECURITY.md](SECURITY.md) | Supported versions, disclosure, threat model |
| `docs/` | The specification, guide, reference and decisions |
| [docs/README.md](docs/README.md) | Map of the documentation |
| [docs/guide.md](docs/guide.md) | The language, in reading order |
| [docs/stdlib.md](docs/stdlib.md) | The standard library |
| [docs/security.md](docs/security.md) | Unsafe boundary, TLS and HTTP policy |
| [docs/syntax.md](docs/syntax.md) | Syntax, and how the surface lowers |
| [docs/menard-spec.md](docs/menard-spec.md) | The specification |
| [docs/decisions.md](docs/decisions.md) | Why the language is shaped this way |
| [.ai-harness/](.ai-harness/README.md) | The work queue: cards on the ai-harness `build` board |
| [docs/design/](docs/design/) | Finished libraries/concurrency design and Builds A–F |
| [docs/reviews/2026-10-24-build-f.md](docs/reviews/2026-10-24-build-f.md) | The Build F review: specification and acceptance criteria |
| `stdlib/` | The library, in Menard |
| `src/` | The compiler, CLI and support modules, in Menard |
| `src/doc/` | The documentation server, static writer and `mn doc` checks |
| `src/repl/` | `mn eval` and the Menard-native REPL |
| `assets/` | Fixed browser assets, including `assets/doc/` for `mn doc` |
| `runtime/` | The C runtime: nursery collector, shadow stack, strings, maps |
| `host/` | The reference interpreter |
| `examples/` | Short programs |
| `tests/` | Host tests, the corpus, and the fixed-point oracle |
