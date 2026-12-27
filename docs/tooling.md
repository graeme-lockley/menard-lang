# Tooling

Commands provided by `./mn` (native) and `bun run host/src/cli/menard.ts`
(host).

| Command | Role |
| --- | --- |
| `mn check` | Typecheck a `.mnd` file (`--json` for machine-readable diagnostics) |
| `mn emit` | Emit LLVM bitcode |
| `mn build` | Compile to a native binary |
| `mn run` | Compile and run |
| `mn test` | Run `@test` lines / `*.test.mnd` suites |
| `mn inter` | Reference interpreter on the TypeScript host |
| `mn fmt` | Format `.mnd` files (see [formatting.md](formatting.md)) |
| `mn eval` | Evaluate one expression in a module context (native `./mn` only) |
| `mn repl` | Interactive Menard-native REPL with history (native `./mn` only) |

`mn eval` and `mn repl` are implemented in Menard under `src/repl/` and are
available only on the native `./mn` driver. The TypeScript host CLI keeps its
reference interpreter (`mn inter`) as the test oracle and does not implement
`eval` or `repl`.

## `mn fmt`

```bash
mn fmt path/to/file.mnd…           # rewrite in place
mn fmt --check path/to/file.mnd…   # unified diff on stderr; exit 1 if dirty
mn fmt --stdin                     # format stdin → stdout
make fmt-check                     # CI target over src/, stdlib/, examples/, tests/
```

Canonical style: [formatting.md](formatting.md). The host CLI
(`menard fmt`) accepts the same flags.

## Standard-library stability tiers

```bash
make stability-lint                 # tier headers, docs/spec sync, internal imports
bun run tools/stability-lint.ts     # same check without make
```

Every `stdlib/*.mnd` module except colocated `*.test.mnd` files declares one
tier in its header, and `tools/stability-lint.ts` embeds the single tier map
that those headers, [`stdlib.md`](stdlib.md#stability-tiers) and specification
§2.8.3 must agree with:

- `@stable` — the signature and behaviour are promised.
- `@experimental` — the surface may change; `std/net` (including TLS), `std/http`
  and `std/rest` are additionally native-only, returning `Err(Unsupported)`
  from result operations under `mn inter`. `std/supervisor` is experimental but
  not native-only.
- `@internal` — no promise; `std/sched` is not for user code. Only `stdlib/`,
  `src/` and `tests/` may import it; any other `.mnd` file is refused by the
  lint.

The lint fails on a missing, duplicate or mismatched tier marker, a missing or
wrong `@module` header, drift in the docs or spec tables, or a user-code
`@internal` import. `make test` and the CI host job run it automatically.


## `mn eval` and `mn repl`

Both commands reuse the compiler front end (`src/reader`, `src/desugar`,
`src/type` and `src/modules`) and a Menard evaluator in `src/repl/`. Neither
command shells out to the TypeScript host CLI.

`mn eval <file.mnd> <expr>` loads the file and its imports, then evaluates the
single expression argument in that module context. The result is printed with
`show` syntax on stdout and the exit status is 0. A parse, desugar, type or
module error prints the same `path:line:column` diagnostic and `help:` as
`mn check`, reports the span, and exits 1. `--json` emits the version-1
diagnostic object on stdout with no interleaved text.

`mn repl [<file.mnd>]` opens the interactive prompt, optionally in the context
of a module and its imports. It supports multiline continuation when a delimiter
or string is unclosed (`... `), keeps the prompt alive after a diagnostic, gives
declarations their module context, prints expression results with `show`, and
exits 0 on `:quit` or EOF.

| REPL command | Effect |
| --- | --- |
| `:type <expr>` | Infer or print the compiler type of an expression; bare names use the typing session and arbitrary expressions go through `type-session-infer` |
| `:help` | Print the commands and the unsupported diagnostic name |
| `:load <file.mnd>` | Replace the module context with a loaded module; a failed load keeps the old context |
| `:history` | Print recorded inputs oldest first, numbered from 1 |
| `:quit` | Exit with status 0 |

Every accepted non-command submission is recorded in memory and appended to the
history file at `$MENARD_HISTORY` when set, otherwise
`$XDG_STATE_HOME/menard/repl-history`, otherwise
`$HOME/.menard/repl-history`. Parent directories are created; if none of those
paths is available the history stays in memory. A history I/O failure prints one
diagnostic to stderr and does not stop the REPL. Colon commands are not
recorded.

### Flags and help

Both commands are native-only. They accept `--json` for machine-readable
diagnostics on stdout and `--help` for their usage text. The `mn --help` command
list and per-command help match `src/mn.mnd`:

```
mn commands:
  eval    Evaluate one expression in a module context
  repl    Start the Menard-native REPL
```

```
usage: mn eval [--json] <file.mnd> <expr>
  --json    Machine-readable diagnostics on stdout
  Evaluate one expression in the module context and print its value
```

```
usage: mn repl [--json] [<file.mnd>]
  --json    Machine-readable diagnostics on stdout
  Start the interactive Menard REPL, optionally in a module context
```

Missing or extra positional arguments print the command usage line and exit 2.

### Supported and unsupported operations

The evaluator covers the core declaration and expression forms plus pure
standard-library operations. Everything outside the table is rejected with
`E_REPL_UNSUPPORTED` at the offending form's span; it never silently evaluates
to a different value and never falls back to the host interpreter.

| Subset | Coverage |
| --- | --- |
| Core forms — supported | `let`, `fn`, `defn`, `defrec`, `variant`, `alias`, `if`, `match`, `guard`, `do`, `loop`, `recur`, `return`, `defer`, `set!`, `project`, `slot`, `tuple`, `ref`, `deref`, `panic`, `?`, `??`, `quote`, `char`, `print-text`, `show`, `show-char`, `print`, `println` |
| Stdlib — supported | Pure `List`, `Map`, `String`, `Char`, `Float`, `Int`, `Maybe`, `Result` and `StringBuffer` operations, records, variants and arithmetic |
| Unsupported — `filesystem/io` | `read-file`, `write-file`, `read-line`, `write`, `exists`, `rename`, `remove`, `ensure-dir`, `list-dir`, `is-dir`, `cwd`, `realpath`, `isatty`, `mtime`, `now-ms` and their `mn_*` primitives |
| Unsupported — `process` | `spawn`, `spawn-capture` and process primitives |
| Unsupported — `network/tls` | `std/net`, `std/http`, `std/rest` and TCP/UDP/TLS `mn_*` primitives |
| Unsupported — `concurrency` | `std/task`, `std/actor`, `std/sched`, `std/supervisor` task and scheduler primitives |
| Unsupported — `ffi/extern` | `extern` declarations and foreign FFI calls |
| Unsupported — `system/env/exit` | `getenv`, `exit`, `arg`, `arg-count`, `dump` and their `mn_*` primitives |

The supported-form list and the unsupported categories (`filesystem/io`,
`process`, `network/tls`, `concurrency`, `ffi/extern`, `system/env/exit`) are
exported from `src/repl/eval.mnd` and pinned by the parity and docs tests.
`E_REPL_UNSUPPORTED` is catalogued in [errors.md](errors.md); do not reuse the
reserved `E_UNSUPPORTED` code.

## Diagnostics

Prefer `mn check --json` for structured errors — see [diagnostics.md](diagnostics.md)
and [AGENTS.md](../AGENTS.md).
