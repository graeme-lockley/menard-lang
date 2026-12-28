# Menard architecture map

This is the map of the live tree: what the three implementations are, how a
program moves through the compiler, where each file lives, how the bootstrap
chain proves agreement, and which invariants and determinism obligations hold
the system together. The normative rules are in
[menard-spec.md](menard-spec.md); the working checklist is in
[AGENTS.md#changing-the-language](../AGENTS.md#changing-the-language).

## Three implementations, one language

Menard has one language and three implementations:

- **The reference host** in `host/src/reader`, `host/src/type`, and
  `host/src/interp` is TypeScript. It reads, typechecks, and interprets Menard
  source, and it is the oracle that runs the compiler source during bootstrap.
- **The compiler** in `src/` is Menard source. It compiles user programs and
  itself, lowering Menard through the front end and emitting LLVM bitcode.
- **The runtime** in `runtime/src` is C. It implements the `mn_*` seam called
  by emitted code and mirrored by the TypeScript host's builtins.

The three are kept on one language: a language change moves both front ends and
both evaluators together, per the success criteria in
[menard-spec.md §1.2](menard-spec.md#12-success-criteria).

## Pipeline and data flow

A source file moves through nine compiler stages:

1. **Read** — `src/reader/read.mnd` turns source bytes into `Ast` (`src/reader/ast.mnd`).
2. **Casing** — `src/reader/casing.mnd` fixes upper/lower names.
3. **Desugar** — `src/desugar/desugar.mnd` and `src/desugar/rest.mnd` lower surface forms to the core.
4. **Modules** — `src/modules/graph.mnd` builds the import graph and flattens it.
5. **Typecheck** — `src/type/check.mnd` over `src/type/types.mnd` produces typed forms.
6. **Close** — `src/close/close.mnd` performs closure conversion.
7. **Root** — `src/root/root.mnd` performs shadow-stack rooting analysis.
8. **Derive** — `src/derive/plan.mnd` and `src/derive/derive.mnd` plan and generate `show`, `=`, `compare`, and `dump`.
9. **Pool, lower, emit** — `src/pool/pool.mnd` and `src/pool/float-bits.mnd` build the static pool; `src/emit/lower.mnd` lowers to `src/emit/llvm-ir.mnd`; `src/emit/bc-writer.mnd` writes bitcode; `src/emit/bitcode.mnd` is the entry point; `clang` links the bitcode with `runtime/src`.

```mermaid
flowchart LR
  SRC["source .mnd"] --> AST["Ast (read + casing)"]
  AST --> CORE["core (desugar + modules)"]
  CORE --> TYPED["typed"]
  TYPED --> CLOSED["closed"]
  CLOSED --> ROOTED["rooted"]
  ROOTED --> DERIVED["derived"]
  DERIVED --> IR["pooled LLVM IR"]
  IR --> BC["bitcode"]
  BC --> LINK["clang link + runtime"]
```

Cross-cutting pieces sit beside the nine stages: `src/cache/cache.mnd` and
`src/cache/sep.mnd` manage the `~/.menard` compile cache; `src/diag/` formats
diagnostics; `src/fmt/` implements the formatter; `src/test/run.mnd`,
`src/test/doctest.mnd`, and `src/test/paths.mnd` run `mn test` and `@test`
lines; `src/tools/` holds development helpers; `src/doc/` implements `mn doc`
over the fixed browser assets in `assets/doc/`; `src/repl/` implements `mn eval`
and `mn repl`; `src/mn.mnd` is the CLI driver.

Debugging tools at the stage boundaries:

- `mn emit --dump-after=reader|desugar|type|close|root|derive` prints each
  pipeline stage's forms to stderr.
- `mn check --json` gives structured diagnostics (schema in
  [diagnostics.md](diagnostics.md)).
- `dump` writes debug output to file descriptor 2, as specified in
  [menard-spec.md §2.16](menard-spec.md#216-debug-output).
- `src/tools/pool-dump.mnd` inspects the static pool and
  `src/tools/read-roundtrip.mnd` checks reader/print round-trips.
- `mn inter` runs the TypeScript reference interpreter instead of native code.
- `~/.menard` caches compile interfaces and objects; pass `--clean` to ignore
  the cache when diagnosing a stale result.

## Source map

Every live `src/**/*.mnd` file is listed here. The last column says whether
[src/README.md](../src/README.md) already names it in its Modules table; files
marked omitted are included in this map because the README table is shorter.

| Path | Role | In `src/README.md` |
| --- | --- | --- |
| `src/mn.mnd` | CLI driver: `check`, `emit`, `build`, `run`, `test`, `inter`, `fmt`, `eval`, `repl` | yes |
| `src/cache/cache.mnd` | `~/.menard` cache interfaces and objects | yes |
| `src/cache/cache.test.mnd` | Colocated cache tests | no — omitted from the Modules table |
| `src/cache/sep.mnd` | `~/.menard` cache separator/toolchain keys | yes |
| `src/close/close.mnd` | Closure conversion | yes |
| `src/derive/derive.mnd` | Generated `show`, `=`, `compare`, `dump` functions | yes |
| `src/derive/plan.mnd` | Which user types need derived operations | yes |
| `src/derive/plan.test.mnd` | Colocated derive-plan tests | no — omitted from the Modules table |
| `src/desugar/desugar.mnd` | Surface forms to core | yes |
| `src/desugar/desugar.test.mnd` | Colocated desugar tests | no — omitted from the Modules table |
| `src/desugar/rest.mnd` | Rest parameters | yes |
| `src/diag/helps.mnd` | Diagnostic help text | no — omitted from the Modules table |
| `src/diag/operator-spacing.mnd` | Operator-spacing diagnostics | no — omitted from the Modules table |
| `src/diag/report.mnd` | Diagnostic text rendering | yes |
| `src/emit/bc-writer.mnd` | LLVM bitcode encoding | yes |
| `src/emit/bitcode.mnd` | `emit` entry: pool, then lower | yes |
| `src/emit/llvm-ir.mnd` | Shared instruction set for lowerer and writer | yes |
| `src/emit/lower.mnd` | Menard to instruction set, including shadow-stack rooting | yes |
| `src/emit/lower.test.mnd` | Colocated lowerer backstop tests | no — omitted from the Modules table |
| `src/fmt/attach.mnd` | Formatting comment/trivia attachment | no — omitted from the Modules table |
| `src/fmt/diff.mnd` | Formatter diff output | no — omitted from the Modules table |
| `src/fmt/emit.mnd` | Formatter emission | no — omitted from the Modules table |
| `src/fmt/format.mnd` | Formatter entry point | no — omitted from the Modules table |
| `src/fmt/trivia.mnd` | Formatting trivia model | no — omitted from the Modules table |
| `src/modules/graph.mnd` | Import graph, flattening, runtime-module names | yes |
| `src/pool/float-bits.mnd` | Float literal bit representation | no — omitted from the Modules table |
| `src/pool/float-bits.test.mnd` | Colocated float-bits tests | no — omitted from the Modules table |
| `src/pool/pool.mnd` | Static pool: dedup by bytes, sort by bytes | yes |
| `src/pool/pool.test.mnd` | Colocated pool tests | no — omitted from the Modules table |
| `src/repl/commands.mnd` | `mn eval` and `mn repl` command drivers | yes |
| `src/repl/eval.mnd` | Menard core-form evaluator | yes |
| `src/repl/eval.test.mnd` | Colocated evaluator tests | yes |
| `src/repl/load.mnd` | Module loader over the compiler front end | yes |
| `src/repl/value.mnd` | Evaluator values, constructors, show and compare | yes |
| `src/reader/ast.mnd` | `Ast` and `Span` | yes |
| `src/reader/casing.mnd` | Upper for types and constructors, lower for values | yes |
| `src/reader/print.mnd` | Forms back to source text | yes |
| `src/reader/read.mnd` | Source bytes to forms | yes |
| `src/reader/read.test.mnd` | Colocated reader tests | no — omitted from the Modules table |
| `src/root/root.mnd` | Rooting analysis | yes |
| `src/test/doctest.mnd` | `@test` lines and doctests | yes |
| `src/test/paths.mnd` | Test path helpers | no — omitted from the Modules table |
| `src/test/run.mnd` | `mn test` runner | yes |
| `src/doc/check.mnd` | Documentation completeness check for `mn doc --check` | yes |
| `src/doc/model.mnd` | Documentation model: root discovery, reader signatures, links, search and mtime cache | yes |
| `src/doc/render.mnd` | HTML pages for `mn doc` with server and static link shapes | yes |
| `src/doc/scan.mnd` | Shared doc-comment scanner for docs catalogue and `mn doc` | yes |
| `src/doc/serve.mnd` | Allow-listed HTTP routes, fixed assets and host validation for `mn doc` | yes |
| `src/doc/static.mnd` | Deterministic static site writer for `mn doc --static` | yes |
| `src/doc/watch.mnd` | 250 ms `Fs.mtime` poller and snapshot refresh for `mn doc --watch` | yes |
| `src/tools/docs.mnd` | Library doc-comment checker | no — omitted from the Modules table |
| `src/tools/docs.test.mnd` | Colocated docs-tool tests | no — omitted from the Modules table |
| `src/tools/pool-dump.mnd` | Pool dump helper | no — omitted from the Modules table |
| `src/tools/read-roundtrip.mnd` | Reader/print round-trip helper | no — omitted from the Modules table |
| `src/type/check.mnd` | Typechecker | yes |
| `src/type/check.test.mnd` | Colocated typechecker tests | no — omitted from the Modules table |
| `src/type/repl-session.test.mnd` | Colocated incremental typing-session tests | yes |
| `src/type/types.mnd` | `Type`, `Scheme`, equality, `show`, orderability | yes |

### Host mirror

The TypeScript host mirrors the front end and evaluator:

| Path | Role |
| --- | --- |
| `host/src/reader` | Lexer, parser, reader, casing, printing, spans |
| `host/src/type` | Reference typechecker and types |
| `host/src/desugar` | Surface-to-core desugaring |
| `host/src/interp` | Reference interpreter, modules, derive, tasks, value model, host pipeline |
| `host/src/diagnostic` | Diagnostics, JSON, helps, operator spacing |
| `host/src/fmt` | Reference formatter |
| `host/src/cli` | Host CLI: `check`, `run`, `fmt`, `fix` |
| `host/src/builtins` | Host collection helpers |
| `host/src/host` | Host entry points |
| `host/src/fix` | Fix rewrites |

### Runtime sources

| Path | Role |
| --- | --- |
| `runtime/src/alloc.c` | Allocation and value layout |
| `runtime/src/char_text.c` | Char and text helpers |
| `runtime/src/closure.c` | Closure calling and representation |
| `runtime/src/equal.c` | Structural equality |
| `runtime/src/float_text.c` | Normative float formatting |
| `runtime/src/gc.c` | Precise collector |
| `runtime/src/gc_internal.h` | Collector internal declarations |
| `runtime/src/io.c` | I/O primitives |
| `runtime/src/map.c` | Persistent map operations |
| `runtime/src/net.c` | Native networking |
| `runtime/src/panic.c` | Panic and exit |
| `runtime/src/print.c` | Printing and show support |
| `runtime/src/sb_gc_main.c` | StringBuffer/GC check harness |
| `runtime/src/shadow.c` | Shadow-stack root helpers |
| `runtime/src/smoke_main.c` | Runtime smoke harness |
| `runtime/src/str.c` | String operations |
| `runtime/src/task.c` | Tasks, cancellation, and `defer` leaves |
| `runtime/src/tls.c` | OpenSSL-backed TLS |
| `runtime/src/variants.c` | Variant constructors and matching helpers |

### Rest of the tree

| Path | Role |
| --- | --- |
| `stdlib/` | Standard library, written in Menard, published as `std/*` |
| `tests/` | Host unit, corpus oracle, semantic, negative, and language tests |
| `docs/` | Specification, guide, syntax, library, diagnostics, decisions |
| `examples/` | Small runnable programs |
| `tools/` | Repository and documentation checks |
| `Makefile` | Build, test, bootstrap, and documentation recipes |
| `VERSION` | The single Menard semver string |

The bootstrap driver is `Makefile`; the module map is
[src/README.md](../src/README.md); the `mn_*` seam catalogue is
[runtime-abi.md](runtime-abi.md).

## Bootstrap chain

`make` builds `./mn` from the Menard compiler source when needed; `make
bootstrap` builds the full chain and runs the fixed-point gate, and `make
check-fixed-point` runs the gate directly. The stages are:

- **stage0** — the TypeScript host interpreter runs `src/mn.mnd` and emits
  `bc0`.
- **stage1** — `clang` links `bc0` with `runtime/src` into the stage1 `mn`
  binary, which emits `bc1` from the same `src/mn.mnd`.
- **stage2** — `clang` links `bc1` with `runtime/src` into the stage2 binary.

The gate compares `bc0 == bc1` and `stage1 == stage2`, then installs stage1 as
`./mn` and compares the driver artifacts. The gate proves agreement between the
two executions and determinism, not correctness; see
[menard-spec.md §2.14](menard-spec.md#214-what-the-bootstrap-gate-proves-and-what-it-does-not).
The target definitions live in [Makefile](../Makefile); the verification matrix
is in [CONTRIBUTING.md](../CONTRIBUTING.md#test-matrix).

```mermaid
flowchart TD
  SRC["src/mn.mnd"] --> S0["stage0: host interpreter"]
  S0 -->|"emits bc0"| BC0["bc0"]
  BC0 -->|"clang link + runtime"| S1["stage1 binary"]
  S1 -->|"emits bc1"| BC1["bc1"]
  BC0 --> CMP["compare bc0 == bc1"]
  BC1 --> CMP
  CMP --> S2["stage2 binary (clang link bc1 + runtime)"]
  S1 --> CMP2["compare stage1 == stage2"]
  S2 --> CMP2
  CMP2 --> MN["install stage1 as ./mn"]
  MN --> ARTS["compare driver artifacts"]
```

## Runtime invariants (stated here, once)

These invariants are stated once, here, and linked elsewhere rather than
repeated:

- **One-word values.** Every runtime value is one machine word with a tag in
  its low bits, or a pointer to an object; the empty word is a valid value of
  every type. The representation is specified in
  [menard-spec.md §2.2](menard-spec.md#22-values-representation-and-arithmetic).
- **Shadow-stack rooting.** The generated code uses `mn_root_push` and
  `mn_root_pop`. `mn_root_push` writes the empty word before pushing; roots
  dominate the branch; loops root at entry and unroot at exit; and roots are
  popped before `musttail` tail calls. Static objects need no root. The rules
  are in
  [menard-spec.md §4.4](menard-spec.md#44-shadow-stack-abi-and-rooting-rules).
- **Static pool.** String literals, Float literals, interned symbol names, and
  nullary constructors are static objects, deduplicated by byte content and
  emitted sorted by byte content; static objects have no word slots and need
  no root. Static-ness is invisible to the language. See
  [menard-spec.md §2.2.1](menard-spec.md#221-objects-layout-kind-location-and-the-static-pool).
- **Unsafe boundary.** `extern` declarations stay in the seam modules listed in
  [runtime-abi.md](runtime-abi.md), which is the single `mn_*` seam catalogue;
  foreign FFI lives under `/ffi/` bridges as described there.

## Determinism obligations

The language fixes six determinism obligations: **O** (Order), **I** (Identity
and pointer order), **T** (Text), and **A** (Arithmetic) are the four main
obligations, with **B** (Boundary) and **S** (Seeds) as the weaker boundary and
seed rules. They are specified in
[menard-spec.md §2.11](menard-spec.md#211-determinism) and
[§3.6](menard-spec.md#36-determinism-requirements).

A deterministic bug can pass the bootstrap gate because stage0 and stage1
execute the same flawed compiler logic on the same source: both agree on the
wrong bitcode, so `bc0 == bc1` still holds. A backend bug can also escape
because the compiler's own run never reaches that backend path, and a bug in a
shared interpreter/runtime convention (for example naive tagged multiply or a
`show` that returns `#<obj>` on built-in composites) can make both hosts agree
on the wrong answer. The bootstrap gate proves only agreement and determinism,
not correctness: see
[menard-spec.md §2.14](menard-spec.md#214-what-the-bootstrap-gate-proves-and-what-it-does-not).
The remedy is the hermetic corpus oracle in `tests/corpus`, semantic and
negative fixtures, and review against the normative text.

## Build F and planned rows

Build F rows describe surfaces landed with their live flow, host mirror, and
proof; planned rows are recorded here so the map does not pretend they already
exist in the tree.

| Surface | Live path or planned flow | Status |
| --- | --- | --- |
| `defer` | `src/reader/read.mnd` parses `defer`; `src/type/check.mnd` checks `infer-defer`; `src/emit/lower.mnd` emits `mn_task_defer_enter`, `mn_task_defer_push`, and `mn_task_defer_leave`; `stdlib/sched.mnd` wraps it; `runtime/src/task.c` implements the leaves. Host mirror: `host/src/type/check.ts`, `host/src/interp/task.ts`. Proof: `tests/defer/`, `tests/semantic/return.mnd`, `tests/negative/defer-top-level.mnd`. | live (Build F) |
| net/TLS | `runtime/src/net.c` and `runtime/src/tls.c` back `stdlib/net.mnd`; `stdlib/http.mnd` and `stdlib/rest.mnd` build on it. Native-only: under `mn inter`, Result operations return typed `Err(Net.Unsupported)`. Proof: `tests/net/`, `tests/http/` (native-only, excluded from the oracle). | live (Build F) |
| supervisor | `stdlib/supervisor.mnd` over `stdlib/actor.mnd` and `stdlib/task.mnd`; proof in `tests/supervisor/`. The review's hardening item is CONC-06. | live (Build F), hardening tracked as CONC-06 |
| Documentation tool | `src/doc/` implements `mn doc` (server, static site, completeness check and watch) over `assets/doc/`; proof: `tests/tool/doc-serve.test.ts`, `tests/tool/doc-static.test.ts`, `tests/tool/doc-watch.test.ts`, `tests/docs/doc-tooling.test.ts`. | live (TOOL-05) |
| REPL/eval | `src/repl/` implements `mn eval` and the Menard-native REPL (TOOL-13); the previously planned row is now live. | live (TOOL-13) |

## Changing the language

Use this checklist, which mirrors
[AGENTS.md#changing-the-language](../AGENTS.md#changing-the-language). The
authority order is the normative [menard-spec.md](menard-spec.md), with
[guide.md](guide.md), [syntax.md](syntax.md), and [stdlib.md](stdlib.md)
following it; record decisions in [decisions.md](decisions.md). The formatting
and commit rules are in [CONTRIBUTING.md](../CONTRIBUTING.md).

1. Update both front ends and typers: `host/src/reader`,
   `host/src/type`, and `src/reader`, `src/type`.
2. Update the surface stages in `src/desugar` and `src/emit/lower.mnd` (plus
   emit/writer stages when lowering changes).
3. Change `runtime/src` and `docs/runtime-abi.md` when the value model or ABI
   moves.
4. Keep both evaluators in step: `host/src/interp` and the native emitted
   path.
5. Move the docs: `docs/menard-spec.md`, `docs/decisions.md`,
   `docs/guide.md`, `docs/syntax.md`, `docs/stdlib.md`, and
   `docs/errors.md`/`docs/diagnostics.md` when diagnostics change.
6. Add proof: a hermetic oracle program in `tests/corpus`, negative fixtures in
   `tests/negative` exercised through both typers, and unit tests in the
   matching `tests/` area.
7. Run `make check-fixed-point` when `src/` changes, before handing off.

## Where to go next

- [CONTRIBUTING.md](../CONTRIBUTING.md) — setup, test matrix, commits, fixtures, doctests.
- [AGENTS.md](../AGENTS.md) — commands, traps, repo map, checklist.
- [reference.md](reference.md) — one-page syntax and library reference.
- [guide.md](guide.md) — guided tour of the language.
- [syntax.md](syntax.md) — surface grammar.
- [menard-spec.md](menard-spec.md) — normative language specification.
- [stdlib.md](stdlib.md) — standard library documentation.
- [errors.md](errors.md) — diagnostic code catalogue.
- [diagnostics.md](diagnostics.md) — JSON and text diagnostic model.
- [tooling.md](tooling.md) — `mn` commands.
- [decisions.md](decisions.md) — decision record.
- [runtime-abi.md](runtime-abi.md) — the `mn_*` seam catalogue.
- [security.md](security.md) and [SECURITY.md](../SECURITY.md) — threat model and disclosure.
- `tests/` — host, corpus, semantic, negative, and language proof.
