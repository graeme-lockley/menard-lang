# Tooling

Commands provided by `./mn` (native) and `bun run host/src/cli/menard.ts`
(host).

| Command | Role |
| --- | --- |
| `mn check` | Typecheck a `.mnd` file (`--json` for machine-readable diagnostics) |
| `mn emit` | Emit LLVM bitcode |
| `mn build` | Compile to a native binary |
| `mn run` | Compile and run |
| `mn test` | Run `@test` lines / `*.test.mnd` suites (see [`mn test`](#mn-test)) |
| `mn inter` | Reference interpreter on the TypeScript host |
| `mn fmt` | Format `.mnd` files (see [formatting.md](formatting.md)) |
| `mn doc` | Serve documentation pages, write a static site, or check doc comments (see [`mn doc`](#mn-doc)) |
| `mn eval` | Evaluate one expression in a module context (native `./mn` only) |
| `mn repl` | Interactive Menard-native REPL with history (native `./mn` only) |

`mn eval` and `mn repl` are implemented in Menard under `src/repl/` and are
available only on the native `./mn` driver. The TypeScript host CLI keeps its
reference interpreter (`mn inter`) as the test oracle and does not implement
`eval` or `repl`.

## `mn test`

`mn test [paths…]` discovers `*.test.mnd` files and any other `.mnd` file that
carries `@test` or `@test-native`, compiles them into a cached suite binary,
and runs each selected case in its own child process. With no path it tests
the current directory.

```
usage: mn test [--json] [--verbose] [--show-output] [--quiet] [--clean] [--filter substr] [--list] [--failed] [--seed N] [--shuffle] [--native-only] [--timeout MS] [paths…]
  --json          Machine-readable results, one JSON object per test
  --verbose       Print each test name
  --show-output   Show program stdout/stderr
  --filter        Only run tests whose name or path contains substr
  --list          List selected tests without running them
  --failed        Only rerun tests that failed last time
  --seed N        Pass N to Test.run-seed() and derive shuffle order
  --shuffle       Run selected tests in deterministic seed order
  --native-only   Run only executable @test-native cases
  --timeout MS    Kill a case after MS milliseconds and report E_TEST_TIMEOUT
```

| Flag | Effect |
| --- | --- |
| `--filter <substr>` | Select cases whose name or path contains `substr`. |
| `--list` | List selected cases without compiling or running them. |
| `--failed` | Rerun only failures recorded in `<MENARD_CACHE>/failed-tests`. |
| `--json` | Emit one JSON object per test on stdout: `name`, `path`, `status` (`passed`, `failed`, or `skipped`), `ms`, `message`, `seed`, and `index`. Compile failures remain the single version-1 diagnostics object in [diagnostics.md](diagnostics.md). |
| `--seed <N>` | Pass `N` to `Test.run-seed()`; default `0`. |
| `--shuffle` | Run in deterministic seed-derived order and report the `order` line. |
| `--native-only` | Run only executable `@test-native` cases. |
| `--timeout <ms>` | Kill a case that outlives the relative deadline and fail it with `E_TEST_TIMEOUT`. |
| `--verbose`, `--show-output`, `--quiet`, `--clean` | Print each name, show captured child output, suppress progress, rebuild the cached suite. |

A `@test-native` case is `skipped` in text and JSON by default, never `passed`.
The default run seed `0` is printed as `seed 0`; failure output prints the seed
and the failing generated value. Both the native driver and the host-interpreted
driver honour `--timeout`. See [guide.md Tests](guide.md#tests) and
[syntax.md §7](syntax.md#7-test-annotations).

## `mn fmt`

```bash
mn fmt path/to/file.mnd…           # rewrite in place
mn fmt --check path/to/file.mnd…   # unified diff on stderr; exit 1 if dirty
mn fmt --stdin                     # format stdin → stdout
make fmt-check                     # CI target over src/, stdlib/, examples/, tests/
```

Canonical style: [formatting.md](formatting.md). The host CLI
(`menard fmt`) accepts the same flags.

## `mn doc`

`mn doc` is the Menard documentation server, static-site writer and doc
completeness check. It is implemented in Menard under `src/doc/`, reads the
fixed browser assets from `assets/doc/`, and shares one doc-comment scanner
(`src/doc/scan.mnd`) and module model with the docs catalogue in
`src/tools/docs.mnd` and `make docs-check`.

```
usage: mn doc [--host HOST] [--port PORT] [--static <dir>] [--watch] [--check] [--no-open]
  --host HOST      Bind host (default 127.0.0.1; wildcard hosts are rejected)
  --port PORT      Bind port (default 8080; 0 picks an ephemeral port)
  --static <dir>   Write the deterministic static site and exit
  --watch          Poll .mnd files every 250 ms and reload pages on change
  --check          Check doc comments and docs/stdlib.md rows; never serves or writes
  --no-open        Do not open a browser when stdout is a TTY
```

`--static` cannot be combined with `--watch` or `--check`; `--check` cannot
be combined with a serve/write option. `--host` accepts an exact IPv4 address
or `localhost`; wildcard hosts (`0.0.0.0`, `::`) are rejected with exit code 2.
`--port` must be an integer in `0..65535`, and `--static` needs a directory
path. When stdout is a TTY, the server opens the printed URL in the browser
unless `--no-open` is passed. The default bind is loopback
`http://127.0.0.1:8080/`; `--port 0` prints the chosen ephemeral port.

### Serving and the browser UI

With no mode flag, `mn doc` loads the documentation model and serves it on the
loopback HTTP server. The index at `/` lists every module in `stdlib/`, `src/`
and the current project, grouped by root. A module page (`/module/<id>`) shows
the module summary, every `pub` declaration with its doc comment, canonical
signature, doctests and a link to its source line (`/source/<id>#L<line>`),
and resolves type and value mentions to module/declaration anchors. Source
pages escape and number the source text; all rendered text is HTML-escaped.

Search is client-side over the generated index (`/search.json`): name and
doc-text matches, keyboard navigation (`/` focuses, arrows move, Enter opens,
Escape clears), and a light/dark theme toggle from `assets/doc/search.js` and
`assets/doc/app.js`. The only routes are `/`, `/module/<id>`, `/source/<id>`,
`/search.json`, `/version` and the fixed `/assets/<name>` files
(`style.css`, `search.js`, `app.js`). Only `GET` and `HEAD` are allowed; other
methods get `405` with `Allow: GET, HEAD`. Missing pages and unsafe or
malformed paths return an HTML `404` rather than touching the filesystem.

### Static site

`mn doc --static <dir>` writes the same model as a self-contained static site
and exits without starting a server. The output uses relative links only and
works from `file://` as well as `python3 -m http.server`:

```
index.html
module/<module>.html
source/<module>.html
assets/style.css
assets/app.js
assets/search.js
search.json
search-index.js
```

`search-index.js` exposes the same index to `file://` pages. Output is
deterministic: LF-only UTF-8 bytes, sorted modules and entries, and no build
timestamp. The writer overwrites only its own paths and leaves unrelated files
already in `<dir>` untouched. DOC-11 consumes this writer for the project docs
site; there is no second site generator. See [decisions.md](decisions.md) for
the rationale.

### Live reload with `--watch`

`mn doc --watch` adds a 250 ms `Fs.mtime` poller over the indexed `.mnd` files.
When any mtime changes, the watcher refreshes the model, atomically swaps the
serving snapshot and increments the snapshot version; pages carry the version
and poll `/version` (with `cache: no-store`) about once a second. When the
version changes, the browser reloads the page. There is no WebSocket or
server-push channel, so the server stays dependency-free. On shutdown the
`Task.scope` cancels and joins the polling child task.

### `--check`

`mn doc --check` validates doc completeness without binding a socket or
writing files. Every `pub let`, `pub runtime`, `pub record`, `pub type` and
`pub alias` must have a contiguous doc comment, every public `let`/`runtime`
must have at least one `@test` or `@test-native` line, and every standard
library public declaration must have a matching signature row in
[`stdlib.md`](stdlib.md) under its module heading. Missing comments, missing
rows and signature drift print `error: <path>:<line>: ...` on stderr and exit
1. `make docs-check` runs this check through the host interpreter before the
`tests/docs` suite, so CI's host job needs no native `./mn` binary.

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
