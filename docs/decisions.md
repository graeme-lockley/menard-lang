# Menard — Decision record

The language these decisions produced is described in [guide.md](guide.md).
This file is the history: what was chosen, what was turned down, and when.

Dated ratifications and reversals, newest first, plus the index of the standing
decisions. The **Current rules** table and **Topic index** below are the
navigation layer: update both in the same commit that changes a rule.

`menard-spec.md` is the specification. It states the design and nothing else —
no rationale-by-narration, no revision history, no argument with itself. This
file carries what the specification does not: *when* a decision was taken, *what
was rejected on the way*, *what is still unresolved*, and the standing rationale
table. `menard-spec-draft.md` is a frozen working draft from earlier in the
project, kept for reference only.

When this file and the specification disagree, the specification wins and this
file is wrong.

**On ADR numbers.** The standing decisions are numbered 1–40 in the index below,
and the dated entries refer to them by those numbers. The specification does not
cite them; it states rules and gives reasons inline, so it stands alone.

**On names and section numbers.** The dated entries are kept as written at the
time, so an older entry may use a name a later revision changed — `print!` before
v0.5.6, for instance — or cite a section number as it stood then. That is
deliberate: this is a record of what was decided, not a second copy of the
specification. Where a name changed, the entry that changed it says so.

---

## Current rules

One row per area. Update this table in the **same commit** that changes a rule.

| Area | Current rule |
| --- | --- |
| representation/GC | [2026-09-25 — Static objects: literals and nullary constructors](#d-2026-09-25-static-objects) |
| syntax | [2026-12-27 — Propagate with `?`, default with `??` (LANG-06)](#d-2026-12-27-lang-06) |
| modules | [2026-12-31 — Standard-library stability tiers (LIB-10)](#d-2026-12-31-lib-10) |
| types | [2026-12-29 — Expected types propagate into lambda parameters (LANG-05)](#d-2026-12-29-lang-05) |
| tooling | [2026-12-28 — `mn test` flags, seeds, native-only skips and per-case timeouts (TOOL-06)](#d-2026-12-28-tool-06) |
| concurrency | [2026-12-27 — HTTP admission backpressure and dynamic task timers (CONC-16)](#d-2026-12-27-conc-16) |
| FFI | [2026-10-17 — FFI modules and Runtime ABI ≠ foreign FFI (Build B)](#d-2026-10-17-ffi-modules) |
| docs | [2026-12-27 — DOC-02: conformance map and measured sizing](#d-2026-12-27-doc-02) |

## Topic index

Every dated entry, grouped by primary area. Prefer a single area; an entry may appear under more than one only when it clearly spans them.

### representation/GC

- [2026-11-04 — Variant constructor order is declaration-order tags (LANG-18)](#d-2026-11-04-lang-18)
- [2026-10-31 — Float total order: monotonic bits, one quiet NaN (LANG-03)](#d-2026-10-31-lang-03)
- [2026-09-25 — Static objects: literals and nullary constructors](#d-2026-09-25-static-objects)
- [2026-09-25 — v0.5.4: no `null`; the empty word is a sentinel, not a reference](#d-2026-09-25-v0-5-4)
- [2026-09-25 — v0.5.2: `StringBuffer` is built in, and a mispricing corrected](#d-2026-09-25-v0-5-2)
- [2026-09-25 — v0.5.1: the surface, the seam, and the collector's shape kinds](#d-2026-09-25-v0-5-1)
- [2026-09-25 — v0.5 ratified](#d-2026-09-25-v0-5)

### syntax

- [2026-12-27 — Propagate with `?`, default with `??` (LANG-06)](#d-2026-12-27-lang-06)
- [2026-12-26 — Pin `defer` semantics and recur-exit cleanups (LANG-15)](#d-2026-12-26-lang-15)
- [2026-12-23 — Early-exit `return`, native `panic` lowering and non-tail `recur` rejection (LANG-12)](#d-2026-12-23-lang-12)
- [2026-10-17 — Postfix `??` Result propagation rejected](#d-2026-10-17-postfix-result)
- [2026-10-10 — Pipe operator `|>`](#d-2026-10-10-pipe)
- [2026-10-10 — Map literals and `?`](#d-2026-10-10-map-literals)
- [2026-10-09 — String-literal escapes (Kestrel's set, adapted)](#d-2026-10-09-string-escapes)
- [2026-10-04 — `cond`, projection, and `Pair` (amends ADR 1)](#d-2026-10-04-cond-pair)
- [2026-10-03 — Infix surface (ADR 1)](#d-2026-10-03-infix)
- [2026-09-25 — `print` / `println`: bare stdout, ADR 39](#d-2026-09-25-print-println)

### modules

- [2026-12-31 — Standard-library stability tiers (LIB-10)](#d-2026-12-31-lib-10)
- [2026-11-04 — Aliased imports carry re-exported types (LANG-16)](#d-2026-11-04-lang-16)
- [2026-10-24 — Aliased imports qualify types and constructors](#d-2026-10-24-aliased-imports)
- [2026-10-17 — Purpose, libraries, and `std/time` seam (Build A)](#d-2026-10-17-build-a)
- [2026-10-15 — Registration, re-export, named patterns, multi-value match](#d-2026-10-15-registration)

### types

- [2026-12-31 — Integer powers and base conversion helpers (LIB-14)](#d-2026-12-31-lib-14)
- [2026-12-31 — Seeded SplitMix64 randomness and generative tests (LIB-13)](#d-2026-12-31-lib-13)
- [2026-12-31 — Collection API fills to Elm parity and deliberate divergences (LIB-07)](#d-2026-12-31-lib-07)
- [2026-12-31 — `list-dir` returns a sorted `List Str` in byte order (LIB-09)](#d-2026-12-31-lib-09)
- [2026-12-31 — JSON encoding is fallible and JSON floats use canonical text (LIB-05)](#d-2026-12-31-lib-05)
- [2026-12-30 — Unicode text: strict UTF-8 decode and Char code points (LIB-03)](#d-2026-12-30-lib-03)
- [2026-12-30 — Heap closures keep a permanent eight-argument limit (LANG-08)](#d-2026-12-30-lang-08)
- [2026-12-30 — `std/float`: strict decimal parse, canonical text, total order and IEEE operations (LIB-01)](#d-2026-12-30-lib-01)
- [2026-12-29 — Expected types propagate into lambda parameters (LANG-05)](#d-2026-12-29-lang-05)
- [2026-12-29 — Local explicit-parameter functions generalize; ordinary local lets do not (LANG-11)](#d-2026-12-29-lang-11)
- [2026-12-28 — Remove `Int.parse`; `Int.from-str` is the only integer parser (LIB-08)](#d-2026-12-28-lib-08)
- [2026-12-27 — Time calendar helpers, closed parse errors and the ISO subset (LIB-11)](#d-2026-12-27-lib-11)
- [2026-11-04 — Constructor-call canonical text for `show` (LANG-01)](#d-2026-11-04-show-text)
- [2026-10-31 — Map keys use `compare`; AVL not HAMT (LIB-06)](#d-2026-10-31-lib-06)
- [2026-10-26 — Canonical Float text: Ryu in C, mirrored in the host (LANG-02)](#d-2026-10-26-lang-02)
- [2026-10-16 — Caml-style n-tuples (amends the multi-value match decision)](#d-2026-10-16-n-tuples)

### tooling

- [2026-12-28 — `mn doc`: one Menard documentation model for server, static site and check (TOOL-05)](#d-2026-12-28-tool-05)
- [2026-12-28 — `mn test` flags, seeds, native-only skips and per-case timeouts (TOOL-06)](#d-2026-12-28-tool-06)
- [2026-12-27 — `mn eval` and the Menard-native REPL (TOOL-13)](#d-2026-12-27-tool-13)
- [2026-12-27 — Stable merge sort for `List` and the static pool (LIB-04)](#d-2026-12-27-lib-04)
- [2026-09-25 — Compiler product is LLVM bitcode (ADR 40)](#d-2026-09-25-llvm-bitcode)
- [2026-09-25 — v0.5.5: `exec` is admitted, in argv form](#d-2026-09-25-v0-5-5)
- [2026-09-25 — v0.5.3: `dump!`, and a gap the spec had been hiding](#d-2026-09-25-v0-5-3)

### concurrency

- [2026-12-30 — Task and wait-cell lifetimes retire on safe points (CONC-15)](#d-2026-12-30-conc-15)
- [2026-12-27 — HTTP admission backpressure and dynamic task timers (CONC-16)](#d-2026-12-27-conc-16)
- [2026-10-31 — Per-Pid pending reply hooks (CONC-05)](#d-2026-10-31-conc-05)
- [2026-10-30 — HTTP limits, lowercase headers, last-wins (CONC-04)](#d-2026-10-30-conc-04)
- [2026-10-26 — Deadlines: timer heap, wait-until, virtual clock (CONC-02)](#d-2026-10-26-conc-02)
- [2026-11-03 — TLS verify-by-default, SNI, typed errors (CONC-03)](#d-2026-11-03-conc-03)
- [2026-11-04 — TLS failure classification complete (CONC-19)](#d-2026-11-04-conc-19)
- [2026-10-26 — Wait-cell `notify-all` + closed cell (CONC-01)](#d-2026-10-26-conc-01)
- [2026-10-24 — Build F: defer, net, HTTP, OpenSSL, bounded mailboxes](#d-2026-10-24-build-f)

### FFI

- [2026-10-17 — FFI proving ground: SQLite (not EventKit)](#d-2026-10-17-sqlite)
- [2026-10-17 — FFI modules and Runtime ABI ≠ foreign FFI (Build B)](#d-2026-10-17-ffi-modules)
- [2026-09-25 — v0.5.6: `!` marks mutation only; `extern` marks the OS](#d-2026-09-25-v0-5-6)

### docs

- [2026-12-27 — DOC-02: conformance map and measured sizing](#d-2026-12-27-doc-02)
- [2026-11-04 — Security policy docs and seam list includes `sched` / `net` (OTH-05)](#d-2026-11-04-oth-05)
- [2026-10-24 — MIT licence](#d-2026-10-24-mit)
- [2026-09-25 — The specification is rewritten as a specification](#d-2026-09-25-spec-rewrite)
- [2026-09-25 — name check closed; v0.4 written](#d-2026-09-25-v0-4)

---

<a id="d-2026-12-28-tool-05" name="d-2026-12-28-tool-05"></a>

## 2026-12-28 — `mn doc`: one Menard documentation model for server, static site and check (TOOL-05)

**Status:** current

### The decision

`mn doc` is a Menard program under `src/doc/` with one shared documentation
model. `src/doc/scan.mnd` is the single doc-comment scanner used by the docs
catalogue (`src/tools/docs.mnd`), the model (`src/doc/model.mnd`) and the
completeness check (`src/doc/check.mnd`). `src/doc/model.mnd` resolves the
`stdlib/`, `src/` and current-project roots deterministically, reads canonical
signatures through the reader/printer, resolves cross-module links, builds the
search index, and caches per-module paths and mtimes so `--watch` refreshes
changed modules and their dependents. Rendering (`src/doc/render.mnd`) has one
page model with server-link and static-link shapes; the fixed browser assets
live in `assets/doc/` and are read at startup, not embedded as source strings.

The CLI (`src/mn.mnd`) exposes `--host`, `--port`, `--static`, `--watch`,
`--check` and `--no-open`. Serving uses `Net.listen-host` with the default
loopback bind `127.0.0.1:8080`; `--host` accepts only an exact IPv4 address or
`localhost` and rejects wildcard hosts (`0.0.0.0`, `::`). The HTTP handler in
`src/doc/serve.mnd` serves an allow-list of routes (`/`, `/module/<id>`,
`/source/<id>`, `/search.json`, `/version`, fixed `/assets/<name>`), accepts
`GET`/`HEAD` only, escapes rendered text and answers traversal or unknown
paths with an HTML 404. There is no authentication, TLS, write endpoint or
filesystem path join from the request.

`mn doc --static <dir>` is the only static site generator: deterministic
LF-only UTF-8 output with relative links, sorted entries, no timestamp, and
`search-index.js` so `file://` pages share the same search index. DOC-11
consumes this writer for the project documentation site rather than adding a
second generator. `mn doc --check` shares the scanner and validates every
`pub` doc comment, public `let`/`runtime` doctest and `docs/stdlib.md`
signature row without binding or writing; `make docs-check` runs it through the
host interpreter before the `tests/docs` suite, so CI needs no native `./mn`.

`--watch` is a 250 ms `Fs.mtime` poller in `src/doc/watch.mnd` running as a
`Task.scope` child. On a change it refreshes the model, swaps the serving
snapshot atomically and bumps the snapshot version; `assets/doc/app.js` polls
`/version` with `no-store` about once a second and reloads on a change. The
choice avoids a WebSocket or push channel and keeps reload dependency-free;
exiting the scope cancels and joins the polling task.

**Sustained-server readiness (AC12).** The documentation server is not claimed
dependable for long-running use until CONC-15 (task/wait-cell reclamation) and
CONC-16 (connection admission and timer capacity) are done; both are now
current ([CONC-15](#d-2026-12-30-conc-15),
[CONC-16](#d-2026-12-27-conc-16)). The server uses
`Http.default-server-config()` admission and limits; the many-short-connection
test in `tests/tool/doc-serve.test.ts` names the bounded dimensions (active
connections, task records/wait cells, scheduler timers and retained heap), and
`tests/http/serve-lifetime.test.ts` holds the steady-state proof.

### Why

Documentation comments in `stdlib/*.mnd` already had a catalogue checker, but a
second parser or renderer for the website would drift from it on doc text,
signatures and `docs/stdlib.md` rows. One Menard scanner and model keep the
catalogue, served pages, static output and `--check` in agreement, and running
the same source under the host interpreter and native `./mn` gives dual-host
proof without a TypeScript-only documentation stack. The loopback, allow-list
and static-writer choices keep the tool local by default and file-traversal
safe, while the mtime-plus-version poll design avoids a new network protocol
or dependency for live reload.

### Rejected

- A separate documentation generator (mdBook, Zola, Astro or a second
  TypeScript generator) with its own parser and config: duplicates the scanner,
  lets signatures and rows drift from `--check`, and creates a second site
  pipeline for DOC-11 to maintain.
- Serving arbitrary files under a doc root or using the filesystem to resolve
  `/module/...`: makes traversal and symlink escapes part of the trust
  boundary; the model lookup and fixed assets are a smaller, testable
  allow-list.
- A WebSocket or server-sent-event reload channel: needs a second protocol,
  upgrade handling and client state for a local tool; the 250 ms poll plus
  `/version` is bounded, dependency-free and works with the one-shot HTTP
  server.
- Binding `0.0.0.0` by default or accepting wildcards as a convenience: would
  expose an unauthenticated plaintext server to the local network; exact-host
  bind and loopback default make exposure deliberate.
- Embedding CSS/JS inside Menard string literals: the language has no
  multiline string literal and generated source strings are hard to review;
  `assets/doc/` files are read once at startup and are separately testable.
- Clearing the static destination before writing: would delete unrelated
  files; the writer overwrites only its own deterministic paths.

### Consequences

- `mn doc` joins the CLI and host `mn --help`; `src/mn.mnd` dispatches the
  flags and validates host/port/flag combinations. `Net.listen-host` and
  `mn_tcp_listen_host` stay the loopback-capable host-bound seam; `mn_tcp_listen`
  is unchanged for compatibility.
- `make docs-check` now starts with `mn doc --check` through the host
  interpreter, so a missing doc comment, missing `docs/stdlib.md` row or
  signature drift fails CI before the docs tests run.
- Proof lives in `tests/tool/doc-scan.test.ts`, `doc-model.test.ts`,
  `doc-render.test.ts`, `doc-search.test.ts`, `doc-serve.test.ts`,
  `doc-static.test.ts`, `doc-check.test.ts`, `doc-watch.test.ts`,
  `doc-perf.test.ts`, `doc-agreement.test.ts`, the docs tests in
  `tests/docs/doc-check.test.ts` and `tests/docs/doc-tooling.test.ts`, and the
  native CLI help test in `tests/unit/cli/help.test.ts`.
- `docs/tooling.md`, `docs/guide.md`, `README.md`, `AGENTS.md`,
  `docs/architecture.md` and `docs/security.md` describe the live command, UI,
  static deployment, watch design and local-server boundary; `docs/architecture.md`
  moves `src/doc/` from planned to live.

---

<a id="d-2026-12-31-lib-14" name="d-2026-12-31-lib-14"></a>

## 2026-12-31 — Integer powers and base conversion helpers (LIB-14)

**Status:** current

### The decision

`std/int` publishes `pow(base: Int, exp: Int) -> Int` and
`from-str-base(s: Str, base: Int) -> Maybe Int`; `std/string` publishes
`from-int-base(n: Int, base: Int) -> Str`. `Int.pow` is pure Menard binary
exponentiation using wrapping `*` modulo 2^63 (`O(log exp)`), with `0^0 = 1`
and every `exp == 0` returning `1`. A negative exponent never panics and never
negates `exp`: it returns the truncated integer reciprocal — `1` when `base`
is `1`, `1` or `-1` by parity when `base` is `-1`, and `0` for every other
base including `0` and `|base| > 1`.

`String.from-int-base` spells `n` in base `2..16` with lowercase digits
`0123456789abcdef`, a leading `"-"` for negative `n`, and `"0"` for zero; a
base outside `2..16` returns the empty-string sentinel `""` rather than
clamping or panicking. It formats negative values in the negative domain
(`0 - n % base`, then `n / base` truncating toward zero), so `min-int` never
negates and `-4611686018427387904` is `"-4000000000000000"` in base 16 and
`"-"` plus 63 digits in base 2. `std/string` does not import `std/int`,
avoiding the module cycle.

`Int.from-str-base` is the reverse parser. It returns the `None` sentinel when
`base` is outside `2..16`, and otherwise accepts an optional leading `-`
(never `+`), at least one digit with leading zeros allowed, ASCII `0-9` and
case-insensitive `a-f`/`A-F`, with each digit strictly less than `base`. Empty
text, a lone `-`, whitespace, trailing junk, invalid digits, and out-of-range
values all return `None` without wrapping, using a pre-multiply range check in
the negative-magnitude domain: `acc >= (limit + digit) / base`, where `limit`
is `-4611686018427387903` for a positive result and `-4611686018427387904` for
a negative result. `max-int` and `min-int` parse exactly, while `max-int + 1`
and `min-int - 1` are `None` in bases 2, 10, and 16. The parser reuses
`String.hex-value` and `String.is-digit-byte` instead of adding byte
classifiers.

The `Int.to-float`/`Float.to-int` conversion ownership stays under LIB-01:
`Int.to-float` remains implemented in `stdlib/int.mnd` through
`String.from-int` and `Float.from-str`, and `Float.to-int` remains owned by
`stdlib/float.mnd` through the LIB-01 truncation runtime. LIB-14 adds two-way
doc-comment and `docs/stdlib.md` cross-references and no duplicate
implementation of either conversion.

### Why

The review asked for powers and base formatting/parsing without a new compiler
or runtime seam. Binary exponentiation is O(log exp) and agrees exactly with
ordinary wrapping multiplication modulo 2^63, and a total negative-exponent
rule keeps the simple `Int -> Int` signature without introducing a panic path
on either host. Handling negative values in the negative domain avoids the
`min-int` negation trap in all three helpers.

### Rejected

- Repeated multiplication for `pow` is O(exp) and hangs on large exponents.
- A panic or `Maybe` for a negative exponent or `0^0` complicates both
  backends; the total rule keeps the documented signature.
- Clamping or panicking on an invalid base returns silently wrong values or
  creates a new panic path; `""` and `None` are the invalid-base sentinels.
- Duplicating or moving `to-float`/`to-int` would fork LIB-01's ownership;
  LIB-14 only cross-references the existing pair.
- Importing `std/int` from `std/string` would create a module cycle; string
  formatting uses only helpers already available in `std/string`.

### Consequences

- `stdlib/int.mnd` exports `from-str`, `to-float`, `pow`, and `from-str-base`;
  `stdlib/string.mnd` exports `from-int-base` without importing `std/int`.
  `docs/stdlib.md`, `docs/guide.md`, and spec §2.8.3 move with the exports.
- No compiler, runtime, `extern`, native-ABI, or CLI change is made.
  `src/` imports `std/string` and `std/int`, so emitted compiler bitcode may
  move with the stdlib source; the fixed-point chain (`make check-fixed-point`,
  stage0/stage1/stage2, `bc0 == bc1`, and the corpus oracle) must stay green.
- Proof lives in doctests in `stdlib/int.mnd` and `stdlib/string.mnd`,
  `tests/corpus/int-helpers.mnd`, `tests/unit/repo/int-api.test.ts`,
  `tests/unit/repo/int-docs.test.ts`, and `tests/unit/repo/lib14-docs.test.ts`.

---

<a id="d-2026-12-31-lib-09" name="d-2026-12-31-lib-09"></a>

## 2026-12-31 — `list-dir` returns a sorted `List Str` in byte order (LIB-09)

**Status:** current

### The decision

`std/fs` publishes `list-dir(path: Str) -> Result (List Str) IoError`. It
returns the entry names in `path` as a `List Str`, sorted in the canonical
byte order (§2.11.O), excluding `.` and `..` and with no trailing separator.
An empty directory is `Ok([])`; a missing path is `Err(NotFound)`, a regular
file is `Err(NotADirectory)`, and an unreadable directory is `Err(Permission)`.

The seam primitives `mn_list_dir` and the host interpreter's `list-dir` stay a
single OS-reading operation returning `Result Str IoError` with newline-joined
names. `stdlib/fs.mnd` is the one place that splits (`String.lines`) and sorts
(`List.sort`) the list, so both hosts share the ordering implementation and
neither runtime builds a Menard `List`. Callers in `src/tools/docs.mnd`,
`src/test/doctest.mnd`, and `stdlib/test.mnd` match `Ok(names)` and pass the
list straight to their existing walkers instead of splitting and re-sorting a
string.

### Why

The specification already declared this API and required the canonical order
(§2.8.3, §2.11.O, §2.11): raw OS directory order is not deterministic across
hosts and filesystems and can leak into emitted bytes and test output. Keeping
the old newline string forced every caller to split and sort, left direct
callers exposed to OS order, and could not distinguish an empty directory from
a failed `opendir`. Sorting once in shared Menard source preserves the one
ordering rule (`List.sort` and `compare`'s raw byte order), keeps the C and
TypeScript seams symmetric, and avoids duplicating list allocation and sorting
in each runtime.

### Rejected

- Sorting inside `mn_list_dir` and the host primitive: duplicates the canonical
  comparator across two runtimes and forces the runtime and host to allocate
  and build a Menard `List`; the seam stays `Result Str IoError`.
- Keeping the newline string and fixing callers: leaves the nondeterministic
  API in place, requires every future caller to remember the split-and-sort
  discipline, and keeps empty-versus-error ambiguous at the seam.
- Adding a separate `list-dir-sorted` or an option flag: leaves the old
  defect callable and adds API surface without benefit.
- Adding a caller-supplied comparator to `List.sort`: the language has one
  canonical order and forbids caller-supplied output comparators (§2.11.O).
- Changing the compiler's OS-primitive tables or arity: the symbol name and
  one-argument convention are unchanged, and emit lowering does not encode the
  return type.
- Adding a TOOL-12 `mn fix` codemod or rewriting §2.11.O: both are explicitly
  out of scope; the ordering rule was already correct and this change makes the
  implementation match it.

### Consequences

- Breaking: `Fs.list-dir` now returns `Result (List Str) IoError`. Existing
  callers migrate as recorded in [migration.md](migration.md#lib-09); the live
  callers in `src/tools/docs.mnd`, `src/test/doctest.mnd`, and `stdlib/test.mnd`
  are updated in the same change and no longer split the old blob.
- `stdlib/fs.mnd` imports `std/list` and `std/string`, declares
  `extern mn_list_dir(path: Str) -> Result Str IoError`, and wraps it with the
  empty-string guard and `List.sort`. `runtime/src/io.c` saves and maps errno
  for `opendir`/`readdir` failures, and `host/src/interp/eval.ts` propagates
  `Host.listDir` errors instead of discarding them; the runtime ABI row states
  the `Result Str IoError` seam.
- Known ABI trade-off: the seam still exchanges newline-joined names, so a
  POSIX filename containing a newline would split into two entries in
  `String.lines`. This is accepted to keep the runtime free of Menard `List`
  allocation and does not change the blob encoding.
- No compiler table, arity, or §2.11.O change: `list-dir`/`mn_list_dir` were
  already one-argument extern symbols. Spec §2.8.3 and §2.11.O stay as written;
  `docs/stdlib.md`, `docs/guide.md`, and `docs/runtime-abi.md` move with the
  live API.
- Proof lives in `tests/io/list-dir.test.ts`, `tests/corpus/list-dir.mnd`,
  `tests/unit/repo/list-dir-callers.test.ts`,
  `tests/unit/repo/list-dir-docs.test.ts`, and
  `tests/unit/repo/list-dir-decision.test.ts`.

---

<a id="d-2026-12-31-lib-13" name="d-2026-12-31-lib-13"></a>

## 2026-12-31 — Seeded SplitMix64 randomness and generative tests (LIB-13)

**Status:** current

### The decision

`std/random` is a pure-Menard explicit-seed SplitMix64 PRNG. A `Random` handle
is a `pub record` of four little-endian 16-bit limbs held in `Ref` cells; each
draw advances only that handle. `seed(n)` sign-extends the signed 63-bit `Int`
to 64 bits. The module exports `seed`, `int` (signed 63-bit bits 63..1),
`int-between` (inclusive rejection sampling over bits 63..2), `float` (top 53
bits divided by `2^53`), `bool` (bit 63), `choice`, and `shuffle` (descending
Fisher-Yates returning a new list). The names carry no `!` because the review
fixes them that way even though every draw advances the handle. The handle has
no derived `show` or `compare` because its fields are `Ref`s. The module has no
`extern`, no runtime op, and no OS-entropy source, and is **not for
cryptography**.

`std/test` adds `TestResult` (`passed`, `iterations`, `seed`, `failing`,
`message`), `default-seed() = 0`, `run-seed()`, `derive-seed(run, name)`,
`seed(name)`, and `for-all(seed, iterations, gen, prop)`. The test runner passes
`show(default-seed())` as the suite binary's `arg(0)`; `run-seed()` parses that
argument with `Int.from-str` and falls back to `default-seed()` when it is
absent or invalid. Per-test derivation folds the name bytes with
`h = (h * 131 + byte) % 1000000007` and takes the first `int` draw from a
fresh SplitMix64 handle seeded with `run + h` (using the same seed encoding as
`std/random.seed`), so no hidden global RNG state leaks between tests.
`for-all` seeds its own handle the same way, stops on the first failing
property, records the failing value with `show` (requiring a showable value
type), and reports the seed and iteration; negative iterations panic and zero
iterations pass. Shrinking and a full property framework are deferred.

### Why

Generative tests need reproducible draws and a run/test seed that is a pure
function of explicit inputs. SplitMix64 is small, has published test vectors,
and is expressible with ordinary 63-bit integer arithmetic over normalized
16-bit limbs, so the interpreter and native build run the same Menard source
without a new runtime symbol or emitter change. Four `Ref` cells keep the state
in a handle rather than a global, and per-name derivation keeps tests
independent.

### Rejected

A new C/runtime `mn_random_*` intrinsic was rejected: it would touch the runtime
ABI, extern tables, LLVM lowering, bitcode records, and host mirror for no
behavioural gain over pure Menard limbs. Writing SplitMix64 with Menard bitwise
or shift operators was rejected because `Int` is signed 63-bit and JavaScript
bitwise operations are 32-bit; normalized limbs avoid both hazards. OS entropy
or a time/`getenv` seed was rejected because the review requires a deterministic
default unless explicitly seeded. A hidden global RNG was rejected in favour of
an explicit handle plus pure `Test.seed(name)` derivation. A shrinker now was
rejected because the review defers a full property framework with shrinking;
`TestResult` already carries the first failing value and seed. A runtime-bearing
`std/random` was rejected for the ABI/bitcode churn. Adding `mn test --seed N`,
failure-seed printing, and the JSON seed/skipped fields was rejected for this
card because TOOL-06 owns those CLI and diagnostic surfaces; this card wires
only the fixed default seed slot.

### Consequences

- `stdlib/random.mnd` is a new `@stable` module and `stdlib/test.mnd` gains the
  generative API, its imports (`std/random`, `std/int`, `std/sys`), doctests,
  and colocated tests in `stdlib/random.test.mnd` and `stdlib/test.test.mnd`.
- `src/test/run.mnd` passes the fixed default seed as `arg(0)`. `stdlib/test.mnd`
  keeps the dual import (`import std/random as Rng` plus
  `pub import std/random (Random)`), and `src/modules/graph.mnd` now records
  source export names for qualified modules and rewrites bare references to
  types re-exported from them, so flattening the driver keeps one `Random`
  identity and resolves `std/test`'s selective `pub import` without a
  duplicate-export or `E_IMPORT` failure. `src/mn.mnd`,
  `src/cache/sep.mnd`, and `src/test/doctest.mnd` are unchanged. TOOL-06 can
  replace the fixed default in `run-files` without changing `Test`'s seed
  derivations.
- The stability tier map, its tests, and §2.8.3 include `std/random` as stable.
- There is no runtime ABI entry, C file, `mn_random` symbol, or host interpreter
  change; `docs/runtime-abi.md` stays unchanged.
- `tests/corpus/random-draws.mnd` compares interpreter and native output over
  10,000 draws, and `tests/phase2/random-runner.test.ts` proves the runner seed
  argument, generated-module use of `Random`, invalid/missing `arg(0)`
  fallback, the negative-iteration panic, and the flattened dual-import path;
  `tests/unit/repo/random-docs.test.ts` pins the documentation to the live
  exports and source predicates.

---

<a id="d-2026-12-31-lib-10" name="d-2026-12-31-lib-10"></a>

## 2026-12-31 — Standard-library stability tiers (LIB-10)

**Status:** current

### The decision

Every library module under `stdlib/` declares exactly one stability tier in its
file header next to `; @module std/<name>`: `; @stable`, `; @experimental`, or
`; @internal`. The accepted tier map is:

- `@stable`: `std/basics`, `std/maybe`, `std/result`, `std/list`, `std/map`,
  `std/set`, `std/tuple`, `std/string`, `std/string-buffer`, `std/char`,
  `std/int`, `std/float`, `std/io`, `std/fs`, `std/time`, `std/path`,
  `std/json`, `std/proc`, `std/sys`, `std/console`, `std/cli`, `std/test`.
- `@experimental`: `std/task`, `std/actor`, `std/supervisor`, `std/net`,
  `std/http`, `std/rest`.
- `@internal`: `std/sched`.

`tools/stability-lint.ts` is the single implementation of this policy. It checks
that every `stdlib/*.mnd` module (excluding `stdlib/list.test.mnd`) has `@module
std/<base>` and exactly one matching marker, that `docs/stdlib.md` and
`docs/menard-spec.md` §2.8.3 group the same modules under the same tiers, and
that no `.mnd` file outside `stdlib/`, `src/`, or `tests/` imports an `@internal`
module. `tests/` is the compiler-owned harness and is allowed to import
`std/sched` to exercise scheduler counters and wait cells directly; everything
else, including `examples/` and any new user file, is user code.

`std/net` and its TLS calls, plus `std/http` and `std/rest` layered on it, are
native-only: under `mn inter` every `Result`-returning network call returns
`Err(Unsupported)` and close operations are inert. `std/supervisor` is
experimental but not native-only.

### Why

The library grew new concurrency and network modules while `std/sched` remained
an internal seam that users could import; without a tier marker a user could not
tell which surface carries a compatibility promise, which may change, and which
is compiler-private. One lint module owns the tier map and cross-checks headers,
both docs, and user imports so prose cannot drift silently.

### Rejected

A compiler diagnostic in both typers is rejected: stability is a library support
policy, not language semantics, and the `tests/` harness needs to import
`std/sched`. Migrating the tests off `std/sched` is rejected because it loses
direct wait-cell, scheduler-counter, and task-status coverage. Checking only in
`src/tools/docs.mnd` is rejected because that single-directory doc-comment
scanner cannot inspect cross-tree imports, temp-root fixtures, `docs/stdlib.md`,
or the spec table. A doc-only convention without a lint is rejected because it
would fail the proof and drift immediately.

### Consequences

- Header comments only change in `stdlib/*.mnd`; no library function body,
  signature, runtime value, emitted bitcode, or runtime ABI changes.
- `make stability-lint` runs the lint, `make test` depends on it, and the CI
  host job invokes it.
- New user code importing `std/sched` fails the lint with a directive to use the
  public `std/task` API; `tests/`, `src/`, and `stdlib/` remain allowed.
- `tests/unit/host/stability-lint.test.ts` locks the markers, tier sync, docs
  promises, native-only boundary, internal-import refusal, and build wiring.

---

<a id="d-2026-12-31-lib-07" name="d-2026-12-31-lib-07"></a>

## 2026-12-31 — Collection API fills to Elm parity and deliberate divergences (LIB-07)

**Status:** current

### The decision

The collection modules adopt the Elm surface where it fills a real gap:
`List` gains `foldr`, `map2`–`map5`, `take-while`, `drop-while`, `scanl`,
`chunks`, `unique`, `group-by`, `count`, `find-index`, and `zip-with`; `Map`
gains `update`, `partition`, `union`, `intersect`, `diff`, and `foldr`; `Set`
gains `foldr` and `partition`; `String` gains code-point-based `reverse`,
`pad`/`pad-left`/`pad-right`, `indexes`, and ASCII-only `to-upper`/`to-lower`;
and `Maybe`/`Result` gain `map3`–`map5` with callback-first ordering and
left-to-right first `None`/`Err` propagation. Every addition is ordinary
Menard over the existing interfaces, collection-last (except cells and paths),
documented, and covered by doctests and corpus proof.

Two named divergences stay deliberate: `List.sortWith` is **not added** because
Menard has one derived order from `compare`; callers use `List.sort-by` with a
derived order and never supply a comparator, preserving determinism (§2.11.O).
`Array` is **not added** because it is a non-goal; lists, maps, sets, and
`StringBuffer` cover the collection needs without a new runtime/GC surface.
`Basics` gains nothing because `Int` and `Float` own numeric functions. `??`
remains the `withDefault` form for `Maybe` and `Result`.

`Map` and `Set` operations rebuild through `keys`, `set`, and `lookup`, so key
order stays language `compare` order and never leaks a caller comparator.
`Map.union(other, m)` keeps the primary piped map `m` on overlap, distinct from
`Map.merge(overlay, base)`; `intersect` and `diff` take values from `m`.
`String.reverse` and padding are code-point-based under LIB-03's UTF-8 policy
(invalid maximal subparts become U+FFFD), `String.indexes` returns byte offsets
including overlaps, and ASCII case mapping preserves every non-ASCII byte.

### Why

Programs ported from Elm or written in its idiom expect these names, and the
missing functions forced hand-rolled folds, zipped maps, scans, grouping,
membership updates, and padding in user and library code. Pure Menard over the
existing public interfaces keeps the interpreter and native build on the same
source, adds no runtime/ABI or compiler intrinsic, and lets `Map`/`Set` ordering
stay deterministic. Rejecting `sortWith` preserves the derived-order rule;
rejecting `Array` avoids a new type and collector surface for no collection gap.

### Rejected

- **Adding `List.sortWith`:** a caller-supplied comparator breaks the single
  derived-order rule and determinism (§2.11.O); `List.sort-by` with a derived
  key is the only ordering API.
- **Adding an `Array` module:** a contiguous representation would add a type and
  runtime/GC surface for a non-goal.
- **Adding numeric `Basics` helpers:** `Int` and `Float` own numeric functions.
- **Implementing `String.reverse` byte-wise:** byte reversal corrupts multi-byte
  UTF-8; LIB-03's `chars-replacing`/`from-chars` gives code-point reversal with
  U+FFFD for invalid subparts.
- **Using `Map` keys for `group-by` and `unique`:** that would require orderable
  keys and lose first-appearance/input order; `==` over a key list preserves
  order and admits any key type.
- **Putting `Map.union` in `Map.merge` priority:** the piped primary map `m`
  keeps its values, pinned by doctests and docs so the two APIs are unambiguous.
- **Adding runtime intrinsics or a new module:** ordinary Menard keeps both
  hosts identical and avoids runtime/ABI and fixed-point surface changes.

### Consequences

- The six stdlib modules export the fills with contiguous doc comments and
  `@test` lines; `docs/stdlib.md` rows, its Elm comparison and deliberate
  divergences note, `docs/guide.md`, and spec §2.8.3 move with them.
- Existing callers are unaffected; no runtime ABI, compiler intrinsic, or host
  interpreter change is involved.
- Proof lives in `tests/corpus/lib07-collections.mnd`,
  `tests/unit/repo/lib07-docs.test.ts`, updated `tests/unit/repo/set-docs.test.ts`,
  and the module doctests (`./mn test stdlib/<module>.mnd`).

---

<a id="d-2026-12-30-lib-03" name="d-2026-12-30-lib-03"></a>

## 2026-12-30 — Unicode text: strict UTF-8 decode and Char code points (LIB-03)

**Status:** current

### The decision

`Str` stays an arbitrary byte sequence and `length` stays bytes. `std/string`
adds the fallible O(n) UTF-8 decoders `chars(s) -> Result (List Char) Utf8Error`
and `char-count(s) -> Result Int Utf8Error`, the total O(n) maximal-subpart
decoder `chars-replacing(s) -> List Char`, and the total O(n) encoder
`from-chars(cs: List Char) -> Str`. `Utf8Error` is
`InvalidByte(Int) | Truncated(Int)`. `InvalidByte(offset)` reports the first
byte index of the first ill-formed sequence: lone continuation (`80..BF`),
invalid lead (`C0`, `C1`, `F5..FF`), missing or invalid continuation, overlong
encoding, surrogate (`ED A0..BF`), or value above `U+10FFFF`.
`Truncated(offset)` reports the lead-byte index when the input ends before the
sequence completes. A present invalid byte wins over truncation (`E0 80` ->
`InvalidByte(0)`; `E0`, `E2 82` -> `Truncated(0)`). `chars` and `char-count`
share one strict validator and return the same error and offset; `char-count`
checks bytes without allocating a list.

`chars-replacing` follows the WHATWG/Unicode maximal-subpart policy: each
ill-formed maximal subpart becomes one `U+FFFD`, and a failing continuation
byte is re-consumed as the next lead (`C2 41` -> `[U+FFFD, 'A']`,
`E2 82 41` -> `[U+FFFD, 'A']`, `E0 80 80` and `ED A0 80` -> three `U+FFFD`
each, truncated `E2 82` -> one `U+FFFD`). `from-chars` emits the UTF-8 encoding
of each scalar in order and matches `String.from-char` on every singleton. All
four helpers are tail-recursive with reverse accumulation and an iterative
reverse, so 1 MiB inputs decode, count, replace, and encode without stack
growth. Nothing normalises, segments grapheme clusters, or special-cases a BOM
(a BOM is an ordinary scalar); NUL is an ordinary byte/scalar, and combining
marks are separate scalars. No Unicode normalisation, anywhere (ADR 22), and no
Unicode case tables.

`std/char` adds `Char.to-code(c) -> Int` and `Char.from-code(n) -> Maybe Char`,
converting to and from the Unicode scalar value (`0..0x10FFFF`, excluding
surrogates `D800..DFFF`; `from-code` returns `None` outside it). These two are
internal compiler-known runtime operations (`mn_char_code`, `mn_char_from_code`
in `runtime/src/char_text.c`, mirrored by host builtins), extern slots 155 and
156. `std/char` remains a non-seam module with no `extern` or `mn_*`; its
predicates and case mappings stay ASCII-only
(`Char.to-upper('\u{E9}') == '\u{E9}'`). The runtime allowlist message now
reads "runtime is confined to stdlib string, char, map, string-buffer, and
float".

### Why

Menard's `Str` is bytes because arbitrary byte sequences — NUL, invalid UTF-8,
raw file contents — are values. Making UTF-8 decoding explicit gives callers a
precise, testable failure (`InvalidByte`/`Truncated` offsets) instead of silent
loss or a locale-dependent interpretation; a separate total replacement decoder
matches WHATWG expectations for text that must always decode. Keeping `length`
in bytes preserves existing string semantics while `char-count` provides scalar
count without allocating a list. Pure Menard codecs reuse the existing
string/`Char`/buffer primitives; only scalar code-point conversion needs a
runtime operation because the tagged immediate `Char` representation is opaque
to Menard source. Tail recursion and reverse accumulation avoid stack growth
and quadratic list append on large (1 MiB) inputs.

### Rejected

- Making `Str` scalar-indexed or changing `length` to count scalars is rejected:
  it breaks byte-level I/O, offsets, and equality/order over bytes.
- Implicit U+FFFD replacement in `chars` is rejected: strict decoding must
  report the exact malformed byte and offset. Returning a bare `Int` error
  rather than `Utf8Error` is rejected because callers need to distinguish an
  invalid byte from a truncated tail and know where it starts.
- Unicode normalization, grapheme-cluster segmentation, BOM stripping, and
  Unicode case tables are rejected: they are outside this card and contradict
  the byte-based, ASCII-only `Char` contract (ADR 22);
  `to-upper('\u{E9}')` intentionally stays `'é'`.
- New runtime intrinsics for the four text codecs are rejected: they are
  expressible in Menard over `String.byte`, `StringBuffer`, and `Char` code
  points with O(n) cost.
- Reusing `str-chars` as the public name is rejected; the shipped API is
  `chars` with `Utf8Error`, and the unimplemented `str-chars` entry is removed
  from §1.4.

### Consequences

- Runtime ABI grows by two symbols (`mn_char_code`, `mn_char_from_code`); the
  compiler extern table now has 157 entries, with the char ops at offsets 155
  and 156 after static strings. The host interpreter mirrors them, and the
  module-graph/runtime allowlists include `char`.
- `stdlib/string.mnd` imports `std/char` and `std/string-buffer`; the four
  Unicode codecs are pure Menard and add no runtime symbols.
- `docs/stdlib.md`, `docs/guide.md`, `docs/menard-spec.md` §1.4/§2.3/§2.8.2/
  §2.8.3, `docs/runtime-abi.md`, `docs/spec-conformance.md`, and `docs/errors.md`
  move with the API; `tests/unit/repo/unicode-docs.test.ts`,
  `tests/unit/repo/char-api.test.ts`, `tests/semantic/unicode.test.ts`,
  `tests/corpus/unicode.mnd`, and `tests/bench/unicode.test.ts` pin the
  behaviour, dual-host agreement, docs sync, and the 1 MiB sanity budget.
- The 1 MiB workload surfaced two structural defects: static `MnShape`
  descriptors were only 4-byte aligned and violated the collector's `shape_ok`;
  fixed with `_Alignas(8)` and a `_Static_assert`; and lowering emitted
  per-iteration root `alloca`s inside loops; fixed by hoisting each function's
  complete root-slot pool into its entry block. Both are pinned by the 1 MiB
  bench.

---

<a id="d-2026-12-31-lib-05" name="d-2026-12-31-lib-05"></a>

## 2026-12-31 — JSON encoding is fallible and JSON floats use canonical text (LIB-05)

**Status:** current

### The decision

`Json.encode` is breaking: it returns `Result Str JsonError` and a new
`Json.encode-pretty` returns the same type. Both share one traversal, so
escaping, explicit sorted key order (sorted from `Map.keys(m)` with a local insertion sort), and float
handling have one implementation. A finite `JsonFloat` is emitted as
`Float.to-str(f)` (the LANG-02 canonical text, e.g. `1.0`, `1e+21`, `-0.0`,
`1.7976931348623157e+308`); a non-finite float (`nan`, `inf`, `-inf`) returns
`Err(UnsupportedFloat)` before any text is appended. There is no separate
`EncodeError` and no infallible `encode-unsafe` path.

Pretty output is fixed and deterministic: two spaces per depth level, empty
arrays/objects stay `[]`/`{}`, non-empty arrays and objects put each element
or `"key": value` entry on its own indented line with commas between entries,
and closing brackets return to the parent indent.

`JsonError` is one closed type. Every decoder error carries a `JsonPos` with a
0-based byte `offset` and 1-based byte `line`/`column`, and a single
`error-message(e)` seam formats `line L, column C (byte O): <detail>` naming
the expected token or grammar. `UnsupportedFloat` is nullary because encoding
has no source position.

The decoder scans one strict RFC 8259 number token and converts with
`Int.from-str` (LIB-08) and `Float.from-str` (LIB-01), never `Int.parse` or a
defaulting `? 0`. Integer tokens that fit the 63-bit `Int` decode as `JsonInt`;
overflowing integers and fractional/exponent tokens decode as `JsonFloat`;
malformed tokens (`01`, `1.`, `1e`, `1e+`, `-`) and overflow to infinity are
`BadNumber` (a leading `+` is rejected as `UnexpectedChar`).

### Why

`show` prints `inf`, `-inf`, and `nan` for non-finite floats, so the old
infallible encoder could emit invalid JSON and forced every caller to assume
validity. The old hand-rolled decimal arithmetic was not correctly rounded
and capped integers at `1e18`, so decode could disagree with the canonical
float text by an ulp. Reusing `Float.to-str`/`Float.from-str` and
`Int.from-str` makes the interpreter and native build share one parser and
formatter, and positioned errors make JSON diagnostics actionable.

### Rejected

A separate `EncodeError` splits one error type and one `error-message` for no
gain; keeping `encode -> Str` plus `encode-unsafe` leaves an invalid-JSON path
in the library; retaining the hand-rolled decimal arithmetic re-introduces
host rounding drift; relying on implicit `Map.keys` order hides the sorted-key
invariant from the encoder; deferring `encode-pretty` would leave the
preferred deterministic pretty API absent; and adding a runtime/ABI primitive
for JSON adds cross-host drift for no benefit. No runtime intrinsic, `mn_*`
ABI entry, emitter, or lowerer change is added.

### Consequences

- Breaking: `Json.encode(v)` changes from `Str` to `Result Str JsonError`;
  live call sites (`src/diag/report.mnd`, `examples/http-user-manager.mnd`)
  match on the result, and `src/diag/report.mnd` falls back to valid empty JSON
  diagnostics if encoding ever fails.
- `JsonPos` and the positioned `JsonError` constructors plus `error-message`
  are the public decoder error surface; `UnsupportedFloat` is on the same
  closed type.
- `src/diag/report.mnd` is part of the compiler bootstrap and `std/json` now
  imports `std/float` and `std/int`, so the bitcode fixed point must be rebuilt
  and re-established (`make check-fixed-point`).
- First compatibility edition `2027` (OTH-10), release line `0.6.0`; the
  `mn fix --rule json-encode` codemod is TOOL-12 and is deferred.
- `docs/stdlib.md`, `docs/guide.md`, `docs/menard-spec.md` §2.8.3, and
  `docs/migration.md` move with the API; sync tests pin the live exports and
  docs.

---
<a id="d-2026-12-30-lang-08" name="d-2026-12-30-lang-08"></a>

## 2026-12-30 — Heap closures keep a permanent eight-argument limit (LANG-08)

**Status:** current

### The decision

The eight-argument closure limit is part of the language and is enforced by
both front ends, not only by the backend. A `fn` parameter list (anonymous
`fn`, named local function, or explicit-parameter local function) takes at
most eight parameters, and an application through a closure value takes at
most eight arguments; the ninth parameter or argument is
`E_TYPE_CLOSURE_ARITY`. A named top-level `defn` called directly, constructor
applications, and `print`/`println` variadics remain exempt. The limit stays
permanently at eight: the fixed `mn_apply_0` through `mn_apply_8` closure
apply ABI and both evaluators already agree on it, and Phase 2 (raising it to
16 or moving to a vector-call ABI) is not taken in this defect fix.

### Why

The backend already rejected more than eight closure arguments, but the host
typer accepted them, so a program could typecheck and then fail to compile or
disagree between the interpreter and native paths. Enforcing the existing
contract in both typers closes that divergence without changing runtime
values, closure layout, closure conversion, or emitted bitcode for valid
programs. Keeping the permanent limit at eight makes the ABI bound explicit
and keeps both front ends aligned with the existing runtime symbols.

### Rejected

Changing only the backend is rejected: the host CLI and `mn inter` use the
host typer and would still accept an invalid closure. Raising the limit to 16
or replacing the fixed apply calls with a vector-call ABI is rejected for this
fix: it expands `runtime/src`, closure conversion, and both evaluators for no
behavioural gain beyond this defect, and is deferred as a separate language
change if ever needed. Rejecting every call with more than eight arguments is
rejected because direct top-level function calls, constructor applications,
and `print`/`println` variadics have no eight-argument closure limit.

### Consequences

- Both typers emit `E_TYPE_CLOSURE_ARITY` at the ninth parameter node or the
  ninth argument node, with the canonical message and help, and suppress the
  generic `E_TYPE_ARITY` for that closure call while still inferring its
  arguments.
- Named local functions are checked before closure conversion so empty-capture
  lifting cannot bypass the limit; imported closures and record-field
  projections are classified as indirect applications.
- Native lowering's two existing closure-application errors remain the
  backend backstop. No runtime, `mn_apply_*`, closure-layout, ABI, closure
  conversion, or emitter change for valid programs.
- Spec §2.6, the guide's "Values and functions" section, syntax §2.1/§8, and
  `docs/errors.md` state the limit; `tests/docs/lang08.test.ts` pins it.

---

<a id="d-2026-12-30-lib-01" name="d-2026-12-30-lib-01"></a>

## 2026-12-30 — `std/float`: strict decimal parse, canonical text, total order and IEEE operations (LIB-01)

**Status:** current

### The decision

`std/float` is the fourth runtime-bearing standard-library module, alongside
`std/string`, `std/map`, and `std/string-buffer`, and is not a seam module: it
declares no `extern` and never calls `mn_*` directly. It owns the float API:
strict whole-string `from-str`, canonical text `to-str` (exactly `show`, sharing
the LANG-02 `mn_format_float`/`formatFloat` implementation), NaN/infinity
predicates, the `nan`/`infinity`/`epsilon` constants, the named total-order
helpers `f<`/`f<=`/`f>`/`f>=`, `abs`, total-order `min`/`max`, and the IEEE
operations `sqrt`/`floor`/`ceil`/`round`/`trunc`. `Float.to-int` truncates toward
zero and returns `None` outside `[-2^62, 2^62)`; `Int.to-float` lives in
`std/int`, imports `std/float`, and rounds to nearest ties-to-even (exact for
`|n| <= 2^53`, correctly rounded for larger 63-bit values). Nine internal
runtime operations (`parse-decimal`, `is-nan`, `is-infinite`, `to-int-trunc`,
`sqrt`, `floor`, `ceil`, `round`, `trunc`) map to new `mn_float_*` C symbols and
host builtins; the runtime-module allowlist adds `/stdlib/float.mnd`.

`Float.from-str` accepts only the strict decimal grammar (optional leading `-`,
digits, optional fraction, optional exponent; at least a `.` or exponent) and
exactly `nan`, `inf`, `-inf`. It rejects empty strings, whitespace, a leading
`+`, trailing junk, `.5`, `1.`, `1e`, `infinity`, and `nan(payload)`; overflow
is `None` and underflow keeps its signed zero. Validation is pure Menard and
`parse-decimal` performs the correctly-rounded conversion.

There is no `Float.compare`. `compare` is the language total order and the only
comparator; the named helpers agree with it under `-inf < finite < +inf < nan`
and `-0.0 < 0.0`, with every NaN canonicalised to one quiet NaN. `Float.min`
and `Float.max` use rest parameters so the same names serve as both the
zero-argument constants and the folds over the total order: `min` with no
arguments returns `DBL_MIN` (`2.2250738585072014e-308`, the smallest positive
normal double), `max` with no arguments returns `DBL_MAX`
(`1.7976931348623157e+308`, the largest finite double), and the folds follow
the same total order (`min(nan, 1.0) = 1.0`, `max(nan, 1.0) = nan`).

### Why

Without the module, callers had no strict float parser, no named spelling of the
canonical text, no NaN/infinity predicates, no named order helpers, and no
portable IEEE math surface; `show` and `compare` existed but were the whole
story. Keeping parsing validation pure Menard makes overflow/underflow and
grammar identical on both hosts, while a tiny runtime conversion preserves
correct rounding. Keeping one canonical-text implementation (LANG-02) and one
comparator (`compare`) avoids duplicate implementations that would drift across
the interpreter, native runtime, and fixed point.

### Rejected

Adding `Float.compare` duplicates the language comparator; adding a second
`to-str` formatter duplicates the LANG-02 formatter; making `std/float` a seam
module would leak `extern mn_*` into a library that can be wrapped behind the
runtime allowlist; module-value globals for constants would expose the libc-name
collision surface, so `nan`/`infinity`/`epsilon`/`min()`/`max()` are zero-arg
functions. Using IEEE `minimum`/`maximum` NaN propagation was rejected: folding
the language total order gives `min(nan, 1.0) = 1.0` and `max(nan, 1.0) = nan`
and keeps `min`/`max` consistent with `compare` and `List.sort`. Accepting
bare integer lexemes or a leading `+` in `from-str` was rejected as a stricter
boundary for this card; JSON may revisit that in LIB-05. Adding a runtime
intrinsic for `Int.to-float` was rejected because the pure Menard decimal
round-trip is correctly rounded and needs no ABI change.

### Consequences

- `stdlib/float.mnd` exports 21 functions and carries the doc comment and `@test`
  lines required by the stdlib docs check; `stdlib/int.mnd` gains `to-float`.
- The runtime allowlist message becomes "runtime is confined to stdlib string,
  map, string-buffer, and float"; `docs/errors.md` and the diagnostic sample
  move with it.
- The compiler extern table grows from 142 to 151 (`mn_float_*` appended after
  `mn_show_char`); the bitcode fixed point must be re-established even though
  `src/mn.mnd` does not import `std/float`.
- `stdlib/float.mnd` is not a seam module and has no `extern`/`mn_*`; the nine
  runtime ops are documented as internal in `docs/runtime-abi.md`.
- Spec §2.8.3 adds `std/float` and `Int.to-float`; §2.12 states Float's total
  order and that `compare` is the only comparator (no `Float.compare`);
  `docs/stdlib.md`, `docs/guide.md`, and `examples/float-ops.mnd` move with the
  API and are pinned by `tests/unit/repo/float-docs.test.ts`.

---

<a id="d-2026-12-30-conc-15" name="d-2026-12-30-conc-15"></a>

## 2026-12-30 — Task and wait-cell lifetimes retire on safe points (CONC-15)

**Status:** current

### The decision

Completed task records stay joinable until their handle is released or a
scope prunes them; retiring them removes the record from the scheduler's global
list and frees fiber/shadow/closure/defers only at a safe point after swap-back
or terminal unwind. Task and wait-cell ids are monotonic and never reused.
`join` stays non-consuming and wakes every joiner; active joiners defer
retirement. Wait cells are freed only once no waiter, timer, I/O registration or
owning task can still reach them.

### Why

Long-lived servers and actor loops spawn and park repeatedly. Retaining every
finished task record, fiber stack, shadow stack, closure and ephemeral wait
cell turns steady-state work into unbounded memory growth, and reusing ids
would let a stale handle alias a new task.

### Rejected

Reusing task or cell ids is rejected: a stale handle must stay harmless.
Consuming `join` or freeing a task while another joiner or a waiter still
references it is rejected: concurrent joiners and timeout paths must observe
the same result. Reclaiming a fiber stack at completion from a still-running
task is rejected; release happens only at a scheduler safe point. Automatic
retirement on completion without release/prune is rejected because repeated
`join` must remain valid.

### Consequences

- The internal scheduler seam adds `mn_task_release`, `mn_task_status`,
  `mn_task_cell_release` and `mn_task_count`; the public façade adds
  `Task.release` and `Task.prune`.
- `Task.scope` exit releases terminal children; `Http.serve-on` prunes the
  serve scope each accept-loop iteration.
- Native fibers, shadow stacks, closures, defers and interpreter task state are
  reclaimed; wait cells are released by sleep, net/TLS parking, mailbox close,
  supervisor unwind and explicit `Sched.release-cell`.
- `docs/design/builds/d-tasks.md` and `docs/runtime-abi.md` carry the ownership
  and lifetime rules; lifetime tests pin repeated/concurrent joins, stale ids,
  wait-cell release and steady-state counts.

---

<a id="d-2026-12-29-lang-05" name="d-2026-12-29-lang-05"></a>

## 2026-12-29 — Expected types propagate into lambda parameters (LANG-05)

**Status:** current

### The decision

Call-argument checking has two passes in both typers. For a known `Fn`
callee, pass one infers each non-lambda argument and unifies it with the
instantiated parameter type; lambda arguments are deferred with their index,
AST and expected parameter type. After pass one the substitution is re-applied
to each deferred expected type, then those lambdas are checked against it, or
inferred without an expected type when the call is over-applied. Argument
types are assembled in original index order before show/compare checks,
return-type substitution and arity reporting. Non-`Fn` callees, `print` and
`println`, constructor applications and rest/arity handling are unchanged. A
reusable expected-type seam (`inferAgainst` in the host, `infer-against` in
Menard) checks a lambda against an expected `Fn` type and otherwise infers and
unifies once; it is used for lambda bodies, top-level `defn` bodies, explicit
local function bodies and pass-two call arguments, so a returned lambda body
inherits the outer return type.

Open unannotated lambda parameters are tracked in a scoped environment entry
saved and restored around each lambda body. When a projection receiver is still
an open type belonging to such a parameter, both typers emit
`E_TYPE_AMBIGUOUS_LAMBDA` at the parameter span with message
`lambda parameter <name> has no known type` and help
`annotate parameter <name> with its record or product type`, return a fresh
variable without a slot/index note, and suppress a cascading mismatch on a
chained projection of that result. Annotated parameters, generic `TParam`
outside a lambda parameter, and known non-record/non-product receivers keep
`E_TYPE_MISMATCH`, including code, message, help and span.

### Why

Pipe desugaring puts the collection last, so `xs |> List.map(fn (u) = u.name)`
was checked with the lambda first, before the collection fixed the element
type. The same eager check failed for direct calls such as
`List.map(fn (u) = u.name, xs)`, `filter` and `sort-by` product projections,
and the resulting `expected a record, found a` message did not tell the user to
annotate. Deferring only lambda arguments while keeping original argument
order gives both typers one explicit order: non-lambda arguments solve the
instantiated parameters, then lambdas see the substituted expected types. The
ambiguity diagnostic names the open parameter and its span when nothing can
solve it, instead of unifying the parameter with a bogus record or product
shape.

### Rejected

- Reordering arguments only inside `std/list` or the `|>` desugarer: that hides
  the defect for one module, while user higher-order functions, `map2`–`map5`,
  `filter` and `sort-by` would still fail before their later arguments are
  checked.
- Eagerly checking the lambda and retrying after later arguments: that emits
  duplicate or misleading diagnostics and can unify an open parameter with a
  shape from the wrong pass.
- Unifying an open lambda parameter with the projected record or product type:
  the type is unknown, and inventing one would make an ambiguous program appear
  well typed or report a cascade of unrelated mismatches.
- Propagating expected types through arbitrary call chains, `if`/`match`
  branches that return unannotated lambdas, or adding general Hindley–Milner
  inference: those are outside this typechecker-only defect fix and remain
  documented limits with explicit annotation as the answer.

### Limits

Expected-type propagation is one call site deep after non-lambda arguments are
solved. A lambda passed through multiple higher-order calls, stored where no
expected `Fn` type reaches it, or constrained only by an empty collection keeps
an open parameter and must be annotated; the ambiguity diagnostic then names
the parameter. Propagation reaches a returned lambda body but not through
`if`/`match` branches that themselves return unannotated lambdas (those need an
annotation); it does reach projections used inside an `if` or `match` body
because the parameter is fixed before the body is checked.

### Consequences

- Both typers move together, with parity tests in
  `tests/semantic/lambda-inference.test.ts` and the generic negative harness; the
  corpus fixture `tests/corpus/lambda-inference.mnd` proves interpreter and
  native agreement.
- `tests/semantic/lambda-inference.mnd` executes the positive pipe, direct,
  nested, returned and `if`/`match` forms; `tests/unit/type/lambda-inference.test.ts`
  covers the ambiguity code, message, help and parameter span plus unchanged
  annotated and generic mismatch paths.
- `docs/errors.md`, the host and Menard help maps, `docs/guide.md` "Values and
  functions", `docs/syntax.md` §2.1 and `docs/menard-spec.md` §2.3 carry the
  diagnostic and limits; `tests/docs/lambda-inference.test.ts` pins the wording
  and compiled guide example while keeping the LANG-08 closure-arity assertions.
- `src/type/check.mnd` is compiler source, so its emitted bitcode changes
  intentionally; rebuilding the bootstrap re-establishes the fixed point
  (`bc0 == bc1 == bc2`). There is no lexer, parser, desugar, lowering, runtime
  or ABI change.

---

<a id="d-2026-12-29-lang-11" name="d-2026-12-29-lang-11"></a>

## 2026-12-29 — Local explicit-parameter functions generalize; ordinary local lets do not (LANG-11)

**Status:** current

### The decision

Top-level functions and local functions that declare type parameters in
brackets generalize; ordinary local `let` bindings do not (spec §2.3). A local
`let id[a](x: a) -> a = x` carries the explicit scheme `∀a. a -> a` and
instantiates it afresh on every use, so `id(1)` and `id("s")` may appear in the
same function body with types `Int` and `Str`. Ordinary local
`let f = fn (x) = x` stays monomorphic, and a `let`-bound `ref([])` is never
generalized. Explicit-parameter local functions have no representation change:
the declared bracket is binder metadata and the types are erased, so runtime
values, closure layout, the ABI, and emitted bitcode are unchanged.

The value restriction is recorded for any future implicit generalization: only
syntactic values may be generalized, never calls such as `ref([])`.

### Why

The bracket syntax on local functions already promised polymorphism. Limiting
generalization to bindings that declare their type parameters explicitly gives
the promised behaviour without adding type inference: ordinary local `let`
remains monomorphic with a clear `E_TYPE_MISMATCH` on a second use, and `ref([])`
cannot become a polymorphic reference.

### Rejected

Implicit let-generalization by free variables (Hindley–Milner) is rejected as
out of scope and unsafe for mutable references without a value restriction.
Generalizing lambdas without explicit brackets is rejected because it would
silently make ordinary local lets polymorphic. Generalizing non-function local
values, including `ref(...)`, is rejected; the value restriction is deferred to
any future implicit-generalization design rather than implemented here. A new
local-poly runtime binder node is rejected because it would widen lowering,
printers, and the ABI for no value-representation change.

### Consequences

- Both typers store local bindings as schemes: an explicit-parameter local
  function binds its declared parameters; ordinary `let`, lambda, and pattern
  bindings bind an empty parameter list and never generalize free variables.
- Local references instantiate on lookup; a call to an explicit-parameter local
  function therefore receives a fresh instance per use.
- No new diagnostic code, runtime ABI symbol, or bitcode change.
- Spec §0, §2.3, §2.8.4, §3.3, the guide's “Polymorphism” section, and syntax
  §2.1 state the rule; tests in `tests/docs/local-poly.test.ts` pin it.

---

<a id="d-2026-12-28-tool-06" name="d-2026-12-28-tool-06"></a>

## 2026-12-28 — `mn test` flags, seeds, native-only skips and per-case timeouts (TOOL-06)

**Status:** current

### The decision

`mn test` runs each selected case in its own child process and accepts a
complete selection/reporting surface: `--filter <substr>` matches a case name
or path, `--list` prints selected cases without compiling or running their
bodies, `--failed` reruns only failures recorded in the cache root's
`failed-tests` file (one `<display>|<name>` line per failure), `--json` writes
one JSON object per test
(`index`, `message`, `ms`, `name`, `path`, `seed`, `status`), `--seed N` passes
`N` to `Test.run-seed()` (default `0`, printed as `seed 0`), `--shuffle` orders
cases deterministically from the same seed and prints the `order` line,
`--native-only` runs only executable `@test-native` cases, and `--timeout MS`
gives each case a relative millisecond deadline. Status is one of `passed`,
`failed`, or `skipped`; a `@test-native` case is `skipped` in text and JSON by
default and is never reported as `passed`. The `@test-native` markers in
`stdlib/net.mnd` and `stdlib/http.mnd` (landed with CONC-10) are surfaced as
skipped cases, and the fake `@test true` placeholder for `supervise` in
`stdlib/supervisor.mnd` became a real cancellation doctest.

Seeded generative failures print the run seed and the failing generated value;
`--seed` reaches `Test.run-seed()` through the suite binary's `arg(0)`.
`--timeout` is implemented once as the process-seam helper
`spawn-capture-timeout(argv, stdin, timeout)` (`mn_spawn_capture_timeout`),
returning `Err(TimedOut)` after killing its own captured child; a non-positive
timeout means no deadline. Both the native driver and the host-interpreted
driver honour it, and expiry fails the case with `E_TEST_TIMEOUT` (`timed out
after <ms>ms`) and a non-zero exit.

Compile diagnostics under `mn test --json` remain the single schema-v1
`{ "version": 1, "diagnostics": [ ... ] }` object described in
[diagnostics.md](diagnostics.md), because a compile failure happens before any
case runs and the version-1 contract is one object on stdout. Once the suite
compiles, `--json` instead emits one JSON object per test per line; the two
shapes never mix. The per-test shape is documented in
[guide.md](guide.md#tests), [tooling.md](tooling.md#mn-test) and
[diagnostics.md](diagnostics.md).

### Why

Filters, listing, JSON lines, failure memory, deterministic seeds and
native-only cases make the colocated suite usable from CI and from an editor
without changing the language or adding a general process-control API. The
timeout seam is deliberately one narrow helper rather than a public `kill`,
signal handler, or timeout variant of `spawn`; the rest of the process API stays
argv-vector only and shell-free. The default seed is fixed and printed so a
failure is reproducible; the shuffle order is derived from the same seed and
reported so two runs can be compared exactly.

### Rejected

- A second public process-control surface (`kill`, signal handling, `spawn`
  timeout): the harness needs only a deadline on its own captured child, and
  §1.3 still refuses general child timeouts.
- A JSON array wrapper around per-test objects: streaming one object per line
  lets the runner report each case as it finishes and keeps the shape small,
  while compile diagnostics keep their existing one-object schema.
- Storing `--failed` state in the repository: the cache root keeps test
  failure bookkeeping out of the working tree.
- Treating `@test-native` as silently ignored: skipping must be visible in text
  and JSON so a native-only case can never look like a pass under the
  interpreter.

### Consequences

- `--filter`, `--list`, `--failed`, `--json`, `--seed`, `--shuffle`,
  `--native-only`, and `--timeout` exist in `src/mn.mnd`/`src/test/run.mnd`;
  `src/test/doctest.mnd` extracts `@test-native`; `stdlib/proc.mnd` and the
  process seam gain `spawn-capture-timeout` and `SpawnError.TimedOut`.
- `docs/guide.md#tests`, `docs/stdlib.md` (Test and Proc),
  `docs/syntax.md#7-test-annotations`, `docs/tooling.md#mn-test`,
  `docs/diagnostics.md`, `docs/errors.md`, `docs/menard-spec.md` (§1.3, §2.8.3,
  §2.9, §2.15, §3.7, §6, §8) and `docs/runtime-abi.md` document the flags,
  skipped native cases, seed defaults/shuffle, and the timeout seam.
- Proof lives in `tests/unit/cli/test-runner.test.ts` (each flag, exit codes,
  failing test, skipped native test, JSON shape, timeout in both drivers, seed
  and shuffle order) and `tests/phase2/random-runner.test.ts` (seed reaches
  `Test.run-seed()` and failures name the seed and failing value).
- `make native-test` and the CI bootstrap job pass the new flags; the existing
  argv-only spawning guarantees remain intact.

---

<a id="d-2026-12-28-lib-08" name="d-2026-12-28-lib-08"></a>

## 2026-12-28 — Remove `Int.parse`; `Int.from-str` is the only integer parser (LIB-08)

**Status:** current

### The decision

`std/int` publishes only `from-str : Str -> Maybe Int` for parsing; `parse`
and its private `parse-rest` helper are removed. `Int.from-str` accepts only
an optional leading `-` followed by one or more ASCII digits. Empty strings,
a lone `-`, a leading `+`, whitespace, and trailing junk are `None`. It
checks the 63-bit range while accumulating — the negative magnitude directly
with threshold `-461168601842738790` and final digit `<= 4`, the positive
magnitude with threshold `461168601842738790` and final digit `<= 3` — so
`-4611686018427387904` and `4611686018427387903` are accepted exactly and
`-4611686018427387905` and `4611686018427387904` are `None` without ever
forming an out-of-range intermediate.

### Why

`Int.parse` returned `0` for `"abc"`, a wrong answer that looks like a real
one. The review asked for it to be removed in favour of the existing honest
`Int.from-str : Str -> Maybe Int` API. The old `from-str` accumulation also
wrapped silently at the 63-bit boundary, turning `4611686018427387904` into
`Some(-4611686018427387904)`. Keeping the range check in the ordinary Menard
library makes the parser exact and total on both the interpreter and the
native build, which execute the same source.

### Rejected

Keeping `Int.parse` as a deprecated alias leaves the lying callable; using
`?? 0` inside `filter-map` turns invalid tokens into zeros instead of
dropping them; clamping on overflow is the same wrong-answer-looking-real
defect; putting overflow detection in the host or native runtime splits the
shared parser; adding the `mn fix --rule int-from-str` codemod here is
TOOL-12's scope.

### Consequences

- Breaking: `Int.parse`/`I.parse` is gone. Live uses migrate by hand to
  `List.filter-map(Int.from-str, ...)`, which produces `List Int` and drops
  invalid tokens, or to explicit `match`/`?? 0` where a default is intended.
- No compiler or runtime ABI change: `stdlib/int.mnd` is not imported by
  `src/mn.mnd`, so the bitcode fixed point is unchanged.
- Edition and version: first compatibility edition `2027` (OTH-10), release
  line `0.6.0`. `mn fix --rule int-from-str` is deferred to TOOL-12 and
  documented in [migration.md](migration.md#lib-08).
- Spec §2.8.3, `docs/stdlib.md`, `docs/guide.md`, `docs/syntax.md`,
  `README.md`, `examples/sc.mnd` and `docs/migration.md` move with the API;
  `tests/unit/repo` sync tests pin the live exports, docs, README example
  and the repository-wide grep.

---

<a id="d-2026-12-27-tool-13" name="d-2026-12-27-tool-13"></a>

## 2026-12-27 — `mn eval` and the Menard-native REPL (TOOL-13)

**Status:** current

### The decision

`./mn` gains `mn eval <file.mnd> '<expr>'` and `mn repl [<file.mnd>]`. The
evaluator lives in Menard under `src/repl/` and reuses `src/reader`,
`src/desugar`, `src/type` and `src/modules`; there is no third parser or type
checker. The TypeScript host CLI does not gain `eval` or `repl`: `mn inter`
remains the reference interpreter and test oracle.

The evaluator covers the core forms (`let`, `fn`, calls, records/variants,
`match`, `if`/`cond`, `loop`/`recur`, `defer`, `Ref`, strings, maps, lists and
arithmetic) and pure stdlib operations. OS/IO/process/network/concurrency/FFI
operations are rejected explicitly at the offending span with
`E_REPL_UNSUPPORTED`, not guessed and never delegated to the host. `ReplError`
carries a span and optional help; load/parse/type errors keep their original
file spans, and a failed REPL submission rolls back both the typing and runtime
sessions.

### The no-REPL non-goal is reversed

An earlier Build F review treated an interactive REPL as a non-goal and named
only `mn eval` as the admitted evaluation mode. That stance is reversed:
`docs/menard-spec.md` §1.3 admits both `mn eval` and the Menard-driven
interactive `mn repl`. The language still refuses a TypeScript REPL or a
second evaluator; the native `./mn` commands are the only eval/REPL surface,
and the host interpreter stays an oracle.

`mn repl` adds `:type` (through the compiler's incremental typing session),
`:help`, `:load` (transactional context replacement), `:history` and `:quit`.
It stores accepted inputs at `$MENARD_HISTORY`, `$XDG_STATE_HOME/menard/repl-history`
or `$HOME/.menard/repl-history`, and keeps them in memory when no path exists.
The runtime seam is `mn_read_line`/`Io.read-line`, which also gives the REPL a
portable line-input primitive.

### Rejected

- A REPL or evaluator written in TypeScript, or shelling out to
  `host/src/cli/menard.ts` — rejected: the review requires the evaluator to live
  in Menard under `src/repl/` and reuse the compiler front end.
- A separate mini-parser/evaluator for the REPL — rejected: it would diverge
  from the compiler's reader, desugarer and typer and lose source spans.
- Evaluating every stdlib/runtime operation — rejected for this slice; the
  supported core forms and pure stdlib stay, and the rest report
  `E_REPL_UNSUPPORTED` explicitly.
- A raw-terminal line editor or completion framework — out of scope; plain
  line input with persistent history meets the startup and scope requirements.

### Consequences

- `src/repl/` owns the evaluator, loader and command loop; `src/mn.mnd` adds
  `eval` and `repl` alongside the existing modes. The host CLI's command surface
  is unchanged and `mn inter` remains the oracle.
- `docs/guide.md`, `docs/tooling.md`, `README.md`, `docs/menard-spec.md` §1.3,
  `docs/errors.md` (`E_REPL_UNSUPPORTED`, `E_REPL_RUNTIME`) and `docs/stdlib.md`
  (`Io.read-line`) document the commands, supported/unsupported subset, history
  path and diagnostic catalogue.
- Proof lives in `tests/repl/` (eval, repl, parity, no-host-dep, perf),
  `src/repl/eval.test.mnd`, `src/type/repl-session.test.mnd`, the catalogue
  sync test and `tests/unit/repo/tool13-docs.test.ts`; `make repl-test` runs
  the REPL suite in CI.

<a id="d-2026-12-27-doc-02" name="d-2026-12-27-doc-02"></a>

## 2026-12-27 — DOC-02: conformance map and measured sizing

**Status:** current

### The decision

Spec §7 records a measured `wc -l` snapshot at the Build F capstone commit
`41a500a` (2026-10-24): Menard compiler 22,336, standard library 4,113, C
runtime 6,197, TypeScript host 12,623, TypeScript tests 5,987, and top-level
documentation 9,222, with the exact commands in §7. The speculative component
table and its speculative totals are removed from §7; the dated
2026-09-25 static-objects entry carries a correction pointing to §7, and the
dated Build B seam table records the seven seam modules including `sched` and
`net`.

`docs/spec-conformance.md` maps every numbered normative spec section to an
existing `file::test` proof and command. `tests/docs/spec-conformance.test.ts`
keeps the map, the §1.2 and §8 claims, the §1.4 absent names, and present-tense
spec prose locked; `tests/docs/spec-sizing.test.ts` keeps the measured sizing
and decisions corrections locked.

### Why

The specification is normative, so a speculative line budget and unbacked
conformance claims misled readers. A dated snapshot with reproducible commands
is honest about when the counts were taken, and the proof map makes drift fail a
test.

### Rejected

Silently rewriting historical estimates without recording the correction;
asserting live line counts without a dated snapshot; inlining the conformance
table into `menard-spec.md`; leaving the seam table at five modules while the
lint and spec list seven.

### Propagated

§4, §7, `docs/spec-conformance.md`, `tests/docs/spec-sizing.test.ts`,
`tests/docs/spec-conformance.test.ts`.

---

<a id="d-2026-12-27-lang-06" name="d-2026-12-27-lang-06"></a>

## 2026-12-27 — Propagate with `?`, default with `??` (LANG-06)

**Status:** current

### The decision

`?` is postfix error propagation and `??` is the binary fallback (see spec
§2.4/§2.5 and [syntax.md](syntax.md) §5.3):

- **`expr ?` propagates a failure.** It binds tighter than every infix
  operator, including `|>`, and needs a space before `?` and whitespace, end,
  or a delimiter after it. In a function whose return type is `Maybe r`,
  `Some(v)` yields `v` and `None` early-returns `None`. In a function whose
  return type is `Result r e`, `Ok(v)` yields `v` and `Err(e)` early-returns
  `Err(e)` with the payload preserved. The error types must match exactly;
  there is no implicit conversion (use `Result.map-error`). A non-container
  operand is `E_TYPE_MISMATCH`. A `?` whose enclosing function cannot return
  the matching container — including `?` in `main` or an `Int`-returning
  function — is `E_TYPE_QUESTION_RETURN`, with help naming the actual return
  type.
- **`expr ?? default` supplies a default.** It is binary, right-associative
  at precedence 0, looser than `|>`, and needs whitespace on both sides. A
  `Maybe a` or `Result a e` yields its payload `a`; the right operand must
  have type `a`, runs only on `None`/`Err`, and on `Err` the error payload is
  discarded. An unconstrained left operand binds to `Maybe a` with fresh `a`.
  `?` is no longer a defaulting form.
- **Lowering reuses LANG-12 `return`.** In the self-hosted typer, after a
  successful check, `?` on `Maybe` becomes
  `(match lhs (Some b) b (None) (return None))` and on `Result` becomes
  `(match lhs (Ok b) b (Err b) (return (Err b)))`; `??` becomes the
  corresponding `Some`/`None` or `Ok`/`Err _` match with the default in the
  missing arm. The host interpreter evaluates the core forms directly; `?`
  calls `unwindReturn` so `defer` cleanups run LIFO and the caller sees the
  propagated value. No new bitcode opcode or runtime ABI symbol is added.
- **Migration.** Every old defaulting `m ? d` use becomes `m ?? d` (the
  one-line `? 0` → `?? 0` rewrite, plus the other defaults); code that should
  propagate now uses `?` in a matching `Maybe`/`Result`-returning function.
  `stdlib/http.mnd`'s `Int.from-str` sites were audited and keep their
  existing error behaviour through explicit matches/`??`.

### Why

The old binary `?` silently discarded an `Err` payload and substituted a
default, so code that read like Rust or Gleam swallowed failures. Splitting
the two operations gives propagation one unambiguous spelling (`?`) and the
fallback another (`??`), and LANG-12's early-exit `return` lets both hosts
share one observable meaning. This supersedes
[2026-10-17 — Postfix `??` Result propagation rejected](#d-2026-10-17-postfix-result)
and amends the `?` rule of
[2026-10-10 — Map literals and `?`](#d-2026-10-10-map-literals); map literals
are unchanged.

### Rejected

Keeping binary `?` with an overloaded defaulting meaning; rewriting `?` in the
desugarer before the `Maybe`/`Result` kind is known; a new opcode or emitter
special case instead of the existing `return` lowering; implicit error-type
conversion; adding the edition switch now (OTH-10 is out of scope).

### Consequences

- Edition and version: the migration targets the first compatibility edition
  `2027` (OTH-10, not yet implemented) on the `0.6.0` release line. Until the
  edition switch lands, LANG-06 is a flag-day change and `mn fix`'s rule is
  TOOL-12.
- Emitted bitcode changes for every function that uses `?` (the `return`
  lowering) and for migrated `??` sites; the bootstrap fixed point and the
  semantic/corpus tests pin agreement.
- Spec §2.4/§2.5, `docs/syntax.md` §5.3, the guide, stdlib docs, README,
  `examples/sc.mnd`, `docs/migration.md`, `docs/errors.md` and
  `docs/diagnostics.md` are updated in the same series.

---

<a id="d-2026-12-27-lib-04" name="d-2026-12-27-lib-04"></a>

## 2026-12-27 — Stable merge sort for `List` and the static pool (LIB-04)

**Status:** current

### The decision

`List.sort` and `List.sort-by` are a stable top-down merge sort in
`stdlib/list.mnd`, and `src/pool/pool.mnd` deletes `str-insert-sorted` and
`sort-strs` and calls `List.sort` at its three pool collection sites. The public
signatures are unchanged. Merge takes the left element on `compare(l, r) <= 0`,
so equal elements and equal keys keep their earlier position; `sort-by`
decorates each element once with `(key(x), x)`, merges comparing keys only, and
extracts the original values. The linear sort helpers use `loop`/`recur` and a
private accumulator reverse so a 100,000-element native build stays within the
C stack; public `List.reverse` is unchanged. `src/derive/plan.mnd` and
`src/fmt/attach.mnd` keep their own private insertion sorts because LIB-04 names
only the static pool, not those copies.

### Why

Insertion sort is O(n²) in comparisons and list traversal, and both
`List.sort`/`List.sort-by` and every compile's pool collection paid it. A
stable O(n log n) merge sort is shared Menard source executed by both hosts, so
interpreter and native agreement is structural rather than two hand-kept
implementations. Measured before/after timings and thresholds are in
[lib04-sort.md](notes/lib04-sort.md).

The compiler's emitted bitcode changes because both `stdlib/list.mnd` and
`src/pool/pool.mnd` are compiled into `src/mn.mnd`. The bitcode fixed point
still holds: both stages compile the same source and the fixed-point gate checks
`bc0 == bc1` and `stage1 == stage2`. There is no runtime ABI or C change, and
`docs/menard-spec.md` §2.11.O is untouched: the static pool is still
deduplicated by byte content and emitted sorted by byte content, and the
derived canonical order is unchanged. Nor is there a spec change to §2.8.3's
List surface.

### Rejected

- Heapsort/introsort/quicksort in `runtime/src/*.c` behind a new `mn_*` ABI
  call: unstable, splits the hosts, and adds an ABI entry.
- Bottom-up merge, natural merge, or timsort: more code and cases than the
  review asks for; top-down stable merge sort is the simplest proof of
  O(n log n) and stability.
- Tie-breaking equal keys by original index or value: changes the derived
  order that §2.11.O and `compare` own, and is unnecessary — taking the left
  element on equality gives stability with no comparator change.
- Recomputing `key` on every merge comparison: O(n log n) key calls instead of
  O(n), while the comparison order is identical.
- Changing only `stdlib/list.mnd` or only `src/pool/pool.mnd`: both O(n²) sites
  are named by LIB-04, and leaving either still pays insertion sort.

### Consequences

- `docs/stdlib.md` rows for `sort` and `sort-by` state “stable, O(n log n)”;
  both live doc comments state the same and the equal-key guarantee.
- Pool output order is byte-for-byte unchanged (the new sort uses the same
  `compare` byte order), verified against `src/pool/pool.test.mnd`,
  `tests/phase2/goldens/pool-basic.txt`, `tests/phase2/static-pool.test.ts`,
  and the synthetic pool dump.
- `sort-by` now evaluates `key` once per element rather than O(n²) times; this
  is inherent in the algorithm and not a guaranteed evaluation-count contract.
- `tests/bench/sort.test.ts` pins interpreter/native 100k and synthetic-pool
  thresholds; `tests/corpus/sort.mnd`, `tests/phase2/sort.test.ts`,
  `stdlib/list.test.mnd`, and `tests/unit/repo/lib04-docs.test.ts` lock the
  edge cases, stability, exact Float order, and docs sync.

---

<a id="d-2026-12-27-conc-16" name="d-2026-12-27-conc-16"></a>

## 2026-12-27 — HTTP admission backpressure and dynamic task timers (CONC-16)

**Status:** current

### The decision

Two operational limits that could turn a stalled peer into process failure move
together. First, the native scheduler's deadline table is no longer a fixed
256-entry `MnTimer` array: `runtime/src/task.c` keeps a heap-allocated array
whose `timer_reserve` doubles capacity through `realloc` before `timer_arm`
inserts, reusing the existing heap remove/fire/delay operations. Normal capacity
growth never panics; a failed `realloc` remains a hard OOM
`mn_panic("mn_task: timer table full")` because there is no recovery path
without a timer slot. The host interpreter already grows its timer list
dynamically, so both hosts agree past 256 concurrent timers.

Second, `std/http` bounds active connections with
`ServerConfig(conn-ms, limits, max-connections)`, `default-max-connections()`
returning **128**, and `default-server-config()` pairing that cap with the 30s
deadline and default `Limits`. `serve-config(port, config, handler)` and
`serve-on-config(listener, config, handler)` expose the configurable loop;
existing `serve` / `serve-timeout` / `serve-timeout-limits` / `serve-on`
delegate with the default config so positional `Limits` constructors and all
call sites stay unchanged. A nonpositive `max-connections` clamps to one. At
capacity the accept loop parks on a scheduler wait-cell gate instead of
accepting or answering 503, so backpressure reaches the kernel listen backlog
(128 requested by `Net.listen`). Each admitted connection runs under a wrapper
whose `defer` decrements the active count and notifies the accept loop on every
exit: normal completion, malformed request, read/write timeout, or task
cancellation. The default 128 sits below the runtime's
`MAX_NET_WAITERS 256`; exhausting that separate net waiter table returns typed
`IoError.Other(ENOMEM)` (HTTP `NetErr(Other(ENOMEM))`), not a panic.

### Why

A burst of stalled or slow HTTP clients previously spawned one task per queued
connection with no active bound, and enough concurrent deadlines could hit the
fixed timer table and panic the whole process. Both failures were operational,
not type or API errors: a bounded server should stall its accept loop under
backpressure and release slots on every exit path, while the scheduler's
process-wide timer table should grow with the workload. Reusing the existing
wait-cell gate and `defer` closes the admission release paths without adding a
runtime API, a new diagnostic, or an `extern` declaration.

### Rejected

- **Raising the fixed timer cap.** A larger constant still panics at the next
  workload size and leaves the interpreter and native runtime with different
  capacity rules; doubling the heap is the same shape as the interpreter's
  list and costs nothing until needed.
- **A typed timer resource error.** There is no public timer-allocation result
  or recovery path in the scheduler wait surface; changing every sleep/deadline
  signature would leak an allocation detail for a case that should grow.
  Failed `realloc` stays a hard OOM panic.
- **HTTP-only 503 rejection at the limit.** Writing a synthetic response spawns
  work to reject work and changes client-visible protocol behaviour; parking
  the accept loop lets the kernel backlog apply honest backpressure.
- **Adding a field to `Limits`.** `Limits` is built positionally in
  `tests/http/hygiene.mnd` and examples; a separate `ServerConfig` preserves
  source compatibility while keeping connection policy distinct from wire
  parsing caps.
- **Growing the 256-slot net waiter table or removing the default gap.** The
  waiter table is a separate runtime concern; the 128 default is deliberately
  below it, and further socket waiters still fail with typed `ENOMEM`.

### Consequences

- `runtime/src/task.c` owns a dynamic timer heap; `tests/task/timers.mnd` and
  the native/interpreter test in `tests/task/task.test.ts` cover 257
  concurrent timers, and `docs/runtime-abi.md` records the growth rule and the
  unchanged 256-slot net waiter limit.
- `stdlib/http.mnd` exports `ServerConfig`, `default-max-connections`,
  `default-server-config`, `serve-config`, and `serve-on-config`; existing
  serve entry points delegate with the default admission bound.
- `tests/http/admission.mnd` and `tests/http/http.test.ts` cover backpressure,
  clamping, release on success/malformed/timeout/cancellation, bounded
  concurrency, and a stalled burst without panic.
- `docs/security.md` (HTTP DoS model) and `docs/stdlib.md` (Http) document the
  admission model, listen backlog, net waiter ceiling, and timer growth;
  `tests/unit/repo/conc16-docs.test.ts` pins the docs to the source.
- No compiler front-end, diagnostic, or runtime ABI symbol changes; existing
  `Limits` call sites are untouched.

---

<a id="d-2026-12-27-lib-11" name="d-2026-12-27-lib-11"></a>

## 2026-12-27 — Time calendar helpers, closed parse errors and the ISO subset (LIB-11)

**Status:** current

### The decision

`std/time` gains pure-Menard calendar helpers on `DateTime`: `add-days`,
`add-hours`, `add-months`, `day-of-week`, and `start-of-day`. `add-months` does
calendar month arithmetic and clamps the day to the target month's length
(leap-aware, negative months included), so 2024-01-31 + 1 month is 2024-02-29
and 2021-01-31 + 1 month is 2021-02-28; `day-of-week` is ISO-8601 (1 = Monday
… 7 = Sunday, 1970-01-01 = 4); `start-of-day` zeroes the time fields and keeps
the date and fixed offset.

`Time.parse` returns `Result Instant TimeError` with the closed
`TimeError = InvalidFormat | InvalidDate | InvalidTime | InvalidOffset`.
Syntax, separator, digit and trailing-junk failures are `InvalidFormat`;
impossible calendar dates (`2021-02-29`, month 13, day 32) are `InvalidDate`;
out-of-range hour, minute or second are `InvalidTime`; offset hours outside
0…23 or minutes outside 0…59 are `InvalidOffset`. The accepted grammar is
exactly `YYYY-MM-DDTHH:MM:SS.mmm` followed by `Z` or `±HH:MM`, with proleptic
Gregorian years 0000–9999 and millisecond precision; no other variants.
`format` emits that grammar and writes `+00:00` as `Z`. Offsets are fixed:
there is no IANA zone database, no DST handling, and no time-zone conversion;
this limitation is stated in the module doc, `docs/stdlib.md` §Time and the
guide.

### Why

`std/time` already had civil conversion, durations, fixed offsets and
ISO-8601, but no calendar arithmetic, weekday or start-of-day helper, and
`parse` checked only shape: `parse("2021-02-30T00:00:00.000Z")`, month 13, hour
25 and offset `+99:99` all returned `Some` because `Maybe Instant` could carry
no diagnostic. The documented grammar lived only in comments. Calendar
arithmetic and parsing stay in `stdlib/time.mnd` so both the interpreter and
the native build execute the same Menard source; the clock seam
(`Host.nowMs()`) is unchanged and `createHost` gains only a test-only optional
`nowMs` injection.

The compiler's emitted bitcode changes because `stdlib/time.mnd` is imported
by `src/mn.mnd`. The fixed point still holds: stage0 and stage1 compile the
same source (`bc0 == bc1`, `stage1 == stage2`). There is no front-end,
diagnostic, runtime ABI or `extern` change.

### Rejected

- Put the helpers on `Instant` + `Offset`: existing `add`/`sub` with
  `of-days`/`of-hours` covers timeline arithmetic; month clamping and weekday
  are civil `DateTime` operations.
- Keep `parse -> Maybe Instant`: `None` cannot satisfy the closed-error
  requirement or distinguish format, date, time and offset failures.
- Validate ranges in the host or native runtime: duplicates logic across hosts
  and breaks the pure-Menard agreement seam.
- Add IANA time zones or DST rules: explicitly out of scope and would add a
  zone database dependency.
- Add a new `parse-strict` name and keep the shape-only parser: leaves the
  ambiguous parser in the public surface and contradicts the review's
  format/parse request.

### Consequences

- Breaking: `Time.parse` changes from `Maybe Instant` to
  `Result Instant TimeError`; only doctests called it in-tree.
- `stdlib/time.mnd` exports `add-days`, `add-hours`, `add-months`,
  `day-of-week`, `start-of-day` and `TimeError`; `@test` doctests,
  `tests/corpus/time.mnd` (interpreter/stage0 agreement through
  `tests/corpus/oracle.test.ts`), and `tests/unit/repo/time-docs.test.ts`
  cover clamping, leap days, rejections, round-trips, documentation sync and
  the guide calendar example.
- `host/src/host/host.ts` `createHost` accepts an optional `nowMs` clock for
  tests; `tests/unit/host/time.test.ts` pins `now-ms`/`now` with a fixed
  clock. Every other time test uses literal instants.
- `docs/stdlib.md` §Time, the `stdlib/time.mnd` module doc and
  `docs/guide.md` "Paths, JSON, and time" document the grammar, error variants
  and fixed-offset limitation; `tests/docs/guide.test.ts` compiles and checks
  the calendar example.

---

<a id="d-2026-12-26-lang-15" name="d-2026-12-26-lang-15"></a>

## 2026-12-26 — Pin `defer` semantics and recur-exit cleanups (LANG-15)

**Status:** current

### The decision

`defer` is fixed as a block statement in both hosts and in the specification
(see spec §2.4, §2.5 and §2.10, and [syntax.md](syntax.md) §5.4):

- **Structured exits only — never `panic` or `exit`.** `defer expr` registers
  a zero-argument cleanup thunk on the current block's defer stack and yields
  `Unit`. The stack runs LIFO when the block exits normally, through
  `return`, through `recur`, or on task cancellation. `panic` and `exit`
  terminate without running pending cleanups. A cleanup that itself panics
  propagates that panic and stops later cleanups. No edition is introduced:
  this pins existing Build F/LANG-12 behavior and introduces no source
  migration.
- **`recur` runs the cleanups of the blocks it exits.** Before rebinding the
  loop bindings (and after evaluating the `recur` arguments), `recur` runs
  the cleanups of every loop-body block it exits, innermost first. Cleanups
  of blocks enclosing the `loop` do not run. The interpreter's `restartLoop`
  calls `taskDeferLeave` for each exited `defer-leave` continuation; the
  native lowerer records `LoopFrame.defer-depth` and emits
  `mn_task_defer_leave` before the rebinding stores. `recur` remains
  guaranteed tail iteration.
- **The expression's value is discarded.** Both typers typecheck the `defer`
  expression, discard its value, and give the statement type `Unit`; any
  expression type is allowed and there is no warning. `defer` does not make a
  tail position, so a `recur` inside it is `E_TYPE_RECUR_TAIL`.
- **Top-level `defer` is a parse error.** `defer` is statement-only; outside a
  block the reader rejects it with `E_PARSE` and message `expected an
  expression`, and both host and native readers agree
  (`tests/negative/defer-top-level.mnd`). No new diagnostic code is added.

### Why

The Build F review (LANG-15) requires the spec to state cleanups for normal
exit, `return`, `recur`, and cancellation, and to say explicitly that
`panic`/`exit` skip them. The two hosts already agreed on every part of that
rule except `recur`: a `defer` in a loop-iteration block whose tail was `recur`
was dropped in both hosts, contradicting "each loop iteration's block has its
own". `tests/semantic/return.mnd` now pins LIFO order, loop-iteration
cleanups, arm scope, exit-time capture, and the `recur` tail rule on both
back ends; `tests/defer/` pins panics, cancellation under GC stress, and the
net helpers' fd closure on normal return and cancellation.

### Rejected

Pinning the dropped-on-`recur` behavior (it contradicts the per-iteration
block rule); running *all* active defers on `recur`, including scopes that
enclose the loop (those must survive the loop); emitting a warning for a
non-`Unit` `defer` expression (the review permits value discard, and both
typers already discard it); defining top-level `defer` as a no-op (the reader
already errors and pinning `E_PARSE` is honest); running cleanups on `panic`
or `exit` (it would require unwinding through a terminal abort and contradicts
the no-exceptions/no-unwind model).

### Consequences

- Spec §2.4/§2.5/§2.10, `docs/syntax.md` §5.4 and the guide's "Cleanup with
  defer" subsection now describe the contract; `docs/runtime-abi.md` already
  documents `mn_task_defer_enter`, `mn_task_defer_push` and
  `mn_task_defer_leave`.
- Emitted bitcode changes on recur-exiting paths (new `mn_task_defer_leave`
  calls); the hermetic oracle compares `tests/semantic/return.mnd` on both
  hosts, and the native build's loop probe is the `321` canary.

---

<a id="d-2026-12-23-lang-12" name="d-2026-12-23-lang-12"></a>

## 2026-12-23 — Early-exit `return`, native `panic` lowering and non-tail `recur` rejection (LANG-12)

**Status:** current

### The decision

Three language/tooling behaviours are fixed by LANG-12 (see spec §2.2, §2.4,
§2.5 and [errors.md](errors.md)):

- **Early-exit `return` unwinds to the enclosing function in both back ends.**
  The interpreter's continuation machine gets a `return` tag and `unwindReturn`,
  which pops to the function's `call` continuation and runs each exited `defer`
  scope's `mn_task_defer_leave` in LIFO order. The native lowerer gives every
  function a shared `return-bb` and rooted `return-slot`, tracks `defer-depth`,
  emits one `mn_task_defer_leave` per exited scope on a `return`, and branches
  through the return block on both the fallthrough and early-return paths. This
  intentionally changes emitted bitcode for every function.
- **String-literal `(panic "message")` lowers natively to `mn_panic_at`.** The
  emitter pools the message as a NUL-terminated global and passes file, clamped
  line and message, so an explicit panic carries the same `path:line` span as
  the interpreter's `PanicError`. Non-literal panic messages are still rejected
  by the native lowerer.
- **`E_TYPE_RECUR_TAIL` rejects a non-tail `recur`.** Both typers mark the tail
  positions of a `loop` body (the body, last form of `do`/block, both `if` arms,
  every `match` arm, the body of a `when` guard) and report `recur is not in tail
  position` outside them. A nested `loop` resets the tail context; `recur` under
  `defer`, `return`, a call operand or an intrinsic is non-tail. The code, help
  string and sample are in `docs/errors.md`, `host/src/diagnostic/helps.ts`,
  `src/diag/helps.mnd` and `tests/negative/bad-recur-nontail.mnd`.

### Why

AC3/AC4 require `tests/semantic/return.mnd` to prove `return` exits a loop,
`match`, block, nested function and `defer` block once, with `Ref` counters, and
to observe LIFO `defer` cleanups (`321`). Before LANG-12 the interpreter's
`return` only evaluated its operand without unwinding and the native lowerer had
no `return` case at all, so the fixture could not be honest on either back end.
`tests/semantic/arithmetic.mnd`'s `panic("…")` guards likewise needed native
`panic` lowering to run through the corpus oracle. AC6 requires a diagnostic on a
non-tail `recur` rather than a guide sentence with no enforcement.

### Rejected

Leaving `return` and native `panic` unimplemented and pinning only the old
behaviour (AC3/AC4 could not pass and the back ends would disagree); rewriting
`src/type/check.mnd`'s recursion to a second oracle; reusing `E_TYPE_RECUR` for
the non-tail case (its help gives wrong advice for a `recur` already inside a
loop); detecting non-tail `recur` only in the emitter (the interpreter would
still accept it, and it must be a `check`-time span diagnostic); a new
`tests/arithmetic/` runner instead of widening the corpus oracle to
`tests/semantic`.

### Consequences

- Spec §2.2 states the arithmetic rules; §2.4/§2.5 and the guide state `return`,
  `while`/`loop` and the `recur` tail rule; `docs/syntax.md` names the error.
- The fixed point still holds despite the return-block bitcode change, and
  `tests/corpus/oracle.test.ts` now compiles and compares every `tests/semantic`
  fixture on both back ends.

---

<a id="d-2026-11-04-show-text" name="d-2026-11-04-show-text"></a>

## 2026-11-04 — Constructor-call canonical text for `show` (LANG-01)

**Status:** current
**Open:** TOOL-12 `show-text` and OTH-10 editions may lag the flag-day.

### The decision

The canonical value-to-text spelling is **constructor-call syntax**, not
Lisp-shaped lists: nullaries are bare (`None`, `Red`); payloads and records
are `Some(1)`, `Point(1, 2)`; lists / maps / products keep `[…]`, `{k => v}`,
`(a, b)`. Built-in composites (`List`, `Maybe`, `Result`, `Map`, products)
are derived per instantiation and must not fall through to `mn_show`'s
`#<obj>` fallback. `print` / `println` share the same text. Every spelling
round-trips through the reader to a value equal under `=`.

### Why

The old `(Some 1)` / `(Point 1 2)` table was neither what source looks like
nor what the native build produced for composites (`#<obj>`). Human-readable
text that round-trips is the point of `show`; agreement without that text is
hollow because the gate does not exercise `show` of composites.

### Migration

Flag-day with [migration.md](migration.md) LANG-01. TOOL-12 `show-text` and
OTH-10 editions can lag; until then, rewrite expectations by hand
(`(Some 1)` → `Some(1)`).

### Consequences

- Spec §2.13 table and round-trip rule; §2.12 names built-ins as derived;
  §2.14 notes the `#<obj>` blind spot.
- Corpus `tests/corpus/show.mnd` and host round-trip tests catch regressions
  the fixed-point gate cannot see.

---

<a id="d-2026-11-04-oth-05" name="d-2026-11-04-oth-05"></a>

## 2026-11-04 — Security policy docs and seam list includes `sched` / `net` (OTH-05)

**Status:** current
**Open:** none.

### The decision

Root [SECURITY.md](../SECURITY.md) states supported versions, private GitHub
disclosure, the threat model (Menard memory safety; C/FFI/OpenSSL trusted), and
out of scope. [docs/security.md](security.md) is the unsafe-boundary doc
(pointer lifetimes, `Str` bytes, ownership, no-shell-string, TLS, HTTP,
native-only net/FFI). Spec §2.7 / §2.15 confinement lists `sys`, `io`, `fs`,
`proc`, `time`, `sched`, `net` plus `/ffi/`, matching the lint and
[runtime-abi.md](runtime-abi.md).

### Why

Build F shipped TLS/HTTP behaviour (CONC-03/04) without a disclosure process or
an auditable unsafe-boundary write-up; §2.7 still omitted `sched`/`net` after
those seams landed.

### Rejected

Dual-host agreement for net/FFI; hard-blocking the security policy on unrelated
tooling.

---

<a id="d-2026-11-04-lang-18" name="d-2026-11-04-lang-18"></a>

## 2026-11-04 — Variant constructor order is declaration-order tags (LANG-18)

**Status:** current

### The decision

Distinct variant constructors compare by **numeric constructor tag**, assigned
in **declaration order** (builtins fixed as in the runtime/`lower.mnd` table;
user constructors from `user-ctor-tag-base`). The host interpreter registers the
same tags and uses them in `compare`; native `mn_compare` shape tags are
unchanged. Derived `compare_T` (rewrite of surface `compare` on user variants)
also orders by declaration index. Spec §2.12 states this rule for user variants
and for `Maybe` / `Result`.

### Why

Host `compare` previously ordered by constructor **name**. Native `mn_compare`
ordered by declaration-order tags, but derived `compare_T` used a `_ -> 1`
fallback that made every unequal pair report `a > b`. A type declared `Z | A`
therefore disagreed across hosts (and even native Map-via-`mn_compare` vs
surface `compare`). Declaration order matches the tags already emitted and is
stable under rename-for-style.

### Rejected

Alphabetical constructor-name order (would require retagging native and would
reorder under cosmetic renames). Keeping the `A | B | C` corpus dodge that hid
the disagreement.

---

<a id="d-2026-10-31-lib-06" name="d-2026-10-31-lib-06"></a>

## 2026-10-31 — Map keys use `compare`; AVL not HAMT (LIB-06)

**Status:** current

### The decision

`(Map K V)` accepts every orderable `K`. Native `key_cmp` and the host Map
comparator both use language `compare` (structural for composites; Float via
the LANG-03 bit order). `Map.keys` order is that same order. The persistent map
remains an AVL tree on both hosts — not a HAMT. `compare` of two maps is
entry-wise over the in-order entries. `Ref` / `Fn` / `StringBuffer` keys stay
compile errors; the runtime panics if one reaches `key_cmp`.

### Why

The C `key_cmp` treated non-Float heap keys as `Str` bytes, so record and
variant keys silently disagreed with the interpreter. Reusing `compare` closes
that hole and matches `List.sort`. Documenting AVL corrects the cost model that
still said HAMT.

### Rejected

Restricting keys to `Int`/`Str` at the typer; panicking instead of structural
compare for composites; replacing AVL with a HAMT.

---

<a id="d-2026-10-31-conc-05" name="d-2026-10-31-conc-05"></a>

## 2026-10-31 — Per-Pid pending reply hooks (CONC-05)

**Status:** current

### The decision

Each `Pid` carries a `pending: Ref (List (() -> Unit))` of reply-close hooks.
`Actor.call` registers `close(reply)` on the target before `cast` and unregisters
after a successful reply; on wait failure it closes the reply, unregisters, and
drops any still-queued `Ask` whose reply mailbox is this one. `serve` /
`serve-state` register the same close around handle+send. `finish-actor` runs the
hooks then closes the actor mailbox / escalates. `Actor.cancel` runs pending hooks
first, then soft-cancels the task, then closes the mailbox and escalates — so
mid-request callers see **`Err(ActorDead)`** (not `ActorCancelled`) and `join`
still reports `Cancelled`. Caller cancel while waiting is **`Err(ActorCancelled)`**.
Panic in a handler remains process-fatal with no cleanup obligation.

### Why

Without pending closes, an actor that returns or is cancelled between dequeue and
reply leaves the caller's reply mailbox open forever; a timeout is a mitigation,
not a fix. Hooks on the Pid are local to the actor that owns the request turn.

### Rejected

A global caller registry or OTP-style link/monitor table (cross-cutting identity
and GC surface). Relying on `call-timeout` / CONC-02 deadlines as the death fix.

---

<a id="d-2026-10-30-conc-04" name="d-2026-10-30-conc-04"></a>

## 2026-10-30 — HTTP limits, lowercase headers, last-wins (CONC-04)

**Status:** current

### The decision

`std/http` normalises header names to ASCII lowercase on parse and keeps
`Map Str Str` with **last-wins** duplicates (documented for `Set-Cookie`).
Default size caps are request line 8 KiB, header block 64 KiB, 100 headers,
body 8 MiB (`Limits` / `default-limits`), configurable per serve/request.
Limit breaches answer **431** / **413** and close; protocol errors answer
**400** as `BadRequest`. `Content-Length` is validated before body allocation;
conflicting CL values and a missing HTTP/1.1 `Host` are rejected. Connections
are one-shot — leftover bytes are not a second request. Public APIs take
relative-ms deadlines (CONC-02); `request` defaults to the same 30s budget as
`serve`. `Net.local-port` exposes `getsockname` so tests can `listen(0)`.

### Why

The previous layer trusted CL, matched only two spellings, dropped duplicates
silently, unboundedly buffered headers, used fixed test ports and `Task.yield`
races, and had no DoS model. Caps plus deadlines make a stalled or malicious
client a bounded problem; lowercase + last-wins is the smallest honest header
policy without a multi-map.

### Rejected

Multi-value header maps / `List (Str * Str)` for Phase 0 (larger API break;
revisit if `Set-Cookie` fidelity becomes required). A new `Deadline` type
(CONC-02 already standardised relative ms). Keep-alive / pipelining (smuggling
surface). Inventing `??` before LANG-06 — invalid CL is a hard `BadRequest`
via `Maybe` match instead of silent `? 0`.

---

<a id="d-2026-10-26-conc-02" name="d-2026-10-26-conc-02"></a>

## 2026-10-26 — Deadlines: timer heap, wait-until, virtual clock (CONC-02)

**Status:** current

### The decision

Blocking waits take a **relative millisecond** budget at the public API and convert
to an absolute **monotonic** deadline at park time (`mn_mono_ms` /
`CLOCK_MONOTONIC` natively). The runtime keeps a min-heap of
`(deadline, task, cell)` entries; due timers soft-resume the waiter with a
timeout outcome (distinct from cancel). Idle `pump` / main wait use
`mn_net_poll` with `min(next_timer, …)` and sleep when there are no FDs.

`mn_task_wait_until(cell, deadline) -> Result Unit Int` encodes
`Err(0)=cancel`, `Err(1)=timeout`. Public surfaces: `Task.sleep-ms` /
`join-timeout` (`JoinTimeout`), `Mailbox.receive-timeout` /
`send-timeout` (`ActorTimeout`), `Net.*-timeout` / TLS timeouts
(`IoError.Timeout`), `Http.request-timeout` and `serve-timeout`. TLS never
calls `poll(..., -1)` on the mutator — it parks like TCP.

The interpreter uses a **virtual monotonic clock** that advances to the next
armed deadline when every task is idle, so host tests are instant and
deterministic. Native tests use sub-100 ms deadlines.

### Why

Without a timer, every park can hang forever and a stalled TLS handshake froze
the single mutator. Relative public ms keep call sites readable; absolute mono
deadlines avoid wall-clock jumps. A third wait outcome (timeout) must not look
like cancel or notify. Virtual time makes the oracle suite non-flaky.

### Rejected

Wall-clock deadlines (`mn_now_ms`); a single `Result Unit Unit` that collapses
timeout into cancel; exposing `mn_net_poll` as Platform API; sharing the
`Timeout` nullary between `ActorError` and `IoError` for pattern matching
(ctor ownership — use `ActorTimeout` / `JoinTimeout` / `IoError.Timeout`).

---

<a id="d-2026-11-03-conc-03" name="d-2026-11-03-conc-03"></a>

## 2026-11-03 — TLS verify-by-default, SNI, typed errors (CONC-03)

**Status:** current

### The decision

`Net.tls-client(fd, host)` requires a hostname, verifies the peer against the
system trust store, checks the hostname, and sends SNI. The only skip path is
`tls-client-insecure` (documented development-only). Handshake failures split
into `IoError.TlsVerifyFailed` (tag 29) and `IoError.TlsHandshakeFailed`
(tag 37); OpenSSL text must not leak. Optional `MENARD_TLS_CA_FILE` adds test
roots; optional `MENARD_TLS_SNI_*` env selects an alternate server cert by SNI.
Parking remains `mn_park_fd` (CONC-02) — this item does not reintroduce mutator
`poll(-1)`.

### Why

Build F’s TLS client accepted any certificate and had no hostname/SNI. That is
a security defect on a native-only network surface users will treat as HTTPS.

### Rejected

Verify-off by default; a single `Other(errno)` for all TLS failures; baking
custom CA paths into the public Menard API (env hook is enough for tests/ops).

---

<a id="d-2026-11-04-conc-19" name="d-2026-11-04-conc-19"></a>

## 2026-11-04 — TLS failure classification complete (CONC-19)

**Status:** current

### The decision

Refine the CONC-03 taxonomy without new `IoError` tags. Handshake and read
paths classify every nonpositive OpenSSL return through `SSL_get_error`:
verify → `TlsVerifyFailed`; protocol `SSL_ERROR_SSL` → `TlsHandshakeFailed`;
transport (`SSL_ERROR_SYSCALL`, abrupt close, truncated record, OpenSSL 3+
`SSL_R_UNEXPECTED_EOF_WHILE_READING`) → `Other(errno)` (else `EIO`); clean
shutdown on read (`SSL_ERROR_ZERO_RETURN`) → `Ok("")`. Transport failures
during handshake are no longer collapsed into `TlsHandshakeFailed`. OpenSSL
queue text is drained, never printed.

### Why

CONC-03’s mapper routed terminal transport failures through the handshake tag,
and `SSL_read == 0` was treated as EOF before consulting `SSL_get_error`, hiding
abrupt closes and truncated records.

### Rejected

A new `TlsError` type or extra `IoError` variants; collapsing all TLS failures
into one tag (still rejected, as under CONC-03).

---

<a id="d-2026-10-26-conc-01" name="d-2026-10-26-conc-01"></a>

## 2026-10-26 — Wait-cell `notify-all` + closed cell (CONC-01)

**Status:** current

### The decision

`mn_task_notify_all` marks a wait cell **closed**, wakes **every** FIFO waiter
(each resumes `Ok`), and leaves the cell closed so a late `wait` after an
alive-check/park race returns immediately without parking. Ordinary
`mn_task_notify` still wakes ≤1 (sticky if none). `Mailbox.close` sets
`alive := false` then `notify-all` on both the receive cell and the space cell.

### Why

A fixed 64-iteration `notify` loop left waiter #65 parked forever; bounded
mailboxes make blocked senders common. Notify-all + closed is O(waiters) and
covers the check-then-park race without timeouts (CONC-02).

### Rejected

Changing normal `notify` to wake-all; a draining loop of single notifies
without a closed bit (still races with late parkers).

---

<a id="d-2026-10-31-lang-03" name="d-2026-10-31-lang-03"></a>

## 2026-10-31 — Float total order: monotonic bits, one quiet NaN (LANG-03)

**Status:** current

### The decision

`Float` is orderable. Every NaN is canonicalised to quiet
`0x7FF8000000000000` at boxing (arithmetic, parse, literals). Ordering uses the
sign-magnitude bit transform `if (sign) ~bits else bits | sign-bit`, compared as
`uint64`, giving `-inf < finite < +inf < nan` and `-0.0 < 0.0`. Equality is bit
equality and agrees with `compare`. The predicates `f<` / `f<=` / `f>` / `f>=`
are language builtins that agree with `compare`; infix `<=` stays Int-only.
Native `Map` accepts `Float` keys under the same order.

### Why

§2.12 previously excluded `Float` while both hosts still sorted floats and
disagreed (`memcmp` vs numeric). A single endian-safe total order closes that
hole before `std/float` (LIB-01). Full Map-key structural compare landed as
LIB-06.

### Rejected

IEEE 754 `totalOrder` (orders NaN payloads); leaving `Float` unorderable;
endian-sensitive `memcmp` ordering.

---

<a id="d-2026-10-26-lang-02" name="d-2026-10-26-lang-02"></a>

## 2026-10-26 — Canonical Float text: Ryu in C, mirrored in the host (LANG-02)

**Status:** current

### The decision

`show` of a `Float` is the shortest round-trip decimal under a fixed Menard
grammar. The **C runtime is the reference** (`mn_format_float` in
`runtime/src/float_text.c`), built on vendored [Ryu](https://github.com/ulfjack/ryu)
(`d2s_buffered`, Boost Software License 1.0, under `runtime/third_party/ryu/`).
The interpreter loads the same object code as WebAssembly
(`host/src/interp/float_text.wasm`) so it cannot drift via `String()` or
`toPrecision()`.

Presentation rules: `nan` / `inf` / `-inf` for non-finites; `0.0` / `-0.0`
for zeros; prefer the shorter of fixed and scientific; scientific uses
lowercase `e` with a mandatory exponent sign; every spelling is a float
lexeme. Those three non-finite spellings are literals. Arithmetic may produce
non-finites (IEEE); NaN bit canonicalisation is LANG-03.

A micro-benchmark of `mn_format_float` against `snprintf("%.17g")` over the
LANG-02 vector set measured **ratio ≈ 0.14** (Menard / `snprintf`; Menard
faster, not materially slower).

### Why

§2.13 called Float the most likely host divergence. `%.15g` and JavaScript
`String()` disagreed on almost every non-trivial value, and some spellings
failed to re-parse. C-first shortest round-trip closes that hole before
LANG-01's scalar half and LANG-03's total order.

### Rejected

Keeping `%g` / locale formatting; using JS `String()` as the host formatter;
panicking on non-finite arithmetic (supersedes the old §2.11.T panic rule).

---

<a id="d-2026-10-24-mit" name="d-2026-10-24-mit"></a>

## 2026-10-24 — MIT licence

**Status:** current

### The decision

Menard is released under the MIT licence. The full text is in `LICENSE` at the
repository root; `host/package.json` declares `"license": "MIT"`.

### Why

MIT is short, permissive and already the default for the surrounding
JavaScript/Bun ecosystem. It gives users the legal right to use, modify and
distribute the implementation without a compatibility review, and it does not
require per-file headers.

### Rejected

Apache-2.0 adds an explicit patent grant but also a notice file and more
process than a small language needs at this stage. A copyleft licence would
limit adoption. A separate contributor licence agreement is a later decision,
not a prerequisite for publishing the source.

---

<a id="d-2026-11-04-lang-16" name="d-2026-11-04-lang-16"></a>

## 2026-11-04 — Aliased imports carry re-exported types (LANG-16)

**Status:** current

### The decision

An `import … as Alias` binds every export of the module under the alias,
including names the module re-exports with `pub import`. After
`import std/net as Net`, write `Net.listen` and `Net.IoError` without a
separate `pub import std/io (IoError)`. The same holds for `Actor.Cancelled`
via `std/actor`'s re-export of `Cancelled`. Re-exports stay qualified under
the alias; they are not merged into unqualified scope. A selective import
name list still requires `pub` (re-export is the selective form). Combining
`import M as A` with `pub import M (…)` must not unbind `A.Ctor`.

### Why

LANG-04 made aliased imports qualify a module's own types and constructors.
Re-exports were missing from the native iface, so call sites that only
aliased `std/net` or `std/actor` failed with `unknown type IoError` /
`Cancelled` and papered over it with redundant `pub import`s from the
defining module. The re-export exists to hide that detail.

### Rejected

Merging re-exports into unqualified scope under `as` was rejected: it
contradicts the LANG-04 / §2.7 rule that `as` qualifies. Allowing a
non-`pub` selective import was deferred; every selective list republishes,
and alias-only use removes the need for leaf workarounds.

---

<a id="d-2026-10-24-aliased-imports" name="d-2026-10-24-aliased-imports"></a>

## 2026-10-24 — Aliased imports qualify types and constructors

**Status:** current

### The decision

An `import … as Alias` binds every export under the alias: values, types and
constructors. With `import std/json as Json`, write `Json.encode`,
`Json.Json`, and `Json.JsonFloat(1.5)`. Unqualified `JsonFloat(1.5)` is not in
scope; a bare `import std/json` is how names are merged.

### Why

§2.7 defines the qualified form as binding a name to the module's exports
instead of merging them. Constructors and types are exports. Keeping only
values qualified was an implementation shortcut in the host typer, not the
language rule; it made `JsonFloat` resolve without the alias and diverged from
the specification.

### Rejected

Making constructors unqualified through `as` was rejected: it contradicts
§2.7, collides names across modules, and makes the import form meaningless for
types. Qualified constructor access is the rule; the host and the native
flatteners must implement it.

---

<a id="d-2026-10-24-build-f" name="d-2026-10-24-build-f"></a>

## 2026-10-24 — Build F: defer, net, HTTP, OpenSSL, bounded mailboxes

**Status:** current

### The decision

Concurrency capstone (Build F): language **`defer`** (LIFO; cancel runs
remaining cleanups); parkable **`std/net`** (TCP+UDP) and **OpenSSL** TLS via
`mn_*`; Menard **`std/http`** + **`std/rest`**; bounded actor mailboxes
(block-on-full, default 1024); **`std/supervisor`** one-for-one helpers.
Networking is **native-only**. The interpreter does not implement a virtual
network: `Result`-returning `mn_tcp_*` / `mn_udp_*` / `mn_tls_*` stubs return
`Err(Unsupported)` (`IoError` tag 36); Unit closes are no-ops; HTTP fails as
`Err(NetErr(Unsupported))`. The hermetic oracle excludes `tests/net` and
`tests/http` with an explicit exclusion table. Details:
[build-f-network.md](design/builds/f-network.md); CONC-10.

### Why

§3.10.1a requires cleanup on cancel before concurrent I/O; Menard-first HTTP
matches the library philosophy; one OpenSSL backend avoids platform `#ifdef`
splits; block-on-full is industrial backpressure. A typed `Unsupported`
boundary is honest dual-host agreement without pretending sockets work under
`mn inter`.

---

<a id="d-2026-10-17-sqlite" name="d-2026-10-17-sqlite"></a>

## 2026-10-17 — FFI proving ground: SQLite (not EventKit)

**Status:** current

### The decision

Build B’s foreign-library example is **SQLite** under
`examples/ffi/sqlite/` (`make sqlite-native`), not in-process EventKit
Reminders. Reminders/TCC needs a helper `.app` or an external CLI (e.g.
remindctl); that is product integration, not an FFI proof. `./mn` stays free
of libsqlite3 — only the dedicated link target pulls it in.

Amends the Build B proving-ground choice in the FFI modules ADR below.

### Why

EventKit proved the `/ffi/` + open-emit path but collapsed under macOS privacy
and EventKit API footguns. SQLite exercises the same conversion boundary on
every host without a special binary identity.

### User documentation

[buildout-libraries-concurrency.md](design/buildout-libraries-concurrency.md) Build B;
[examples/ffi/sqlite/README.md](../examples/ffi/sqlite/README.md).

---

<a id="d-2026-10-17-ffi-modules" name="d-2026-10-17-ffi-modules"></a>

## 2026-10-17 — FFI modules and Runtime ABI ≠ foreign FFI (Build B)

**Status:** current

### The decision

**Foreign FFI** is a conversion layer outside the Runtime ABI. Apps and
`stdlib/` never treat `mn_*` as “call any C.” Proving ground: **SQLite** under
`examples/ffi/sqlite/` (open / exec / query / close).

**Where `extern` may live (amends ADR 27):**

| Module class | Path rule | Allowed `extern` symbols |
|---|---|---|
| Seam | `stdlib/{sys,io,fs,proc,time,sched,net}` | `mn_*` only (Runtime ABI) |
| FFI | path contains `/ffi/`, not under `stdlib/` | non-`mn_*` only (foreign link symbols) |
| Everywhere else | — | no `extern` |

Seam modules include `sched` and `net` (Build F; OTH-05): the authoritative seven
are `sys`, `io`, `fs`, `proc`, `time`, `sched`, `net`, as in ADR 27 and
[menard-spec.md](menard-spec.md) §2.7 / §2.15.

`extern` remains never `pub`. Emit declares FFI symbols as LLVM prototypes
(same `MnWord` calling convention as seam) without adding them to the Runtime
ABI catalogue. Link extras (`.c`, system libs) stay out of the global
runtime object list — e.g. a dedicated `sqlite-native` target.

**No new Menard numeric / byte types** for FFI; convert at the bridge
(`Int`/`Str`/…). C→Menard callbacks are out of scope until the single-mutator
story (Builds C/D).

Interpreter: foreign symbols stay unbound (hard error); dual-host agreement is
not claimed for FFI.

### Why

Build A clarified Runtime ABI vs Platform API. Build B proves Platform capability
can grow via an external conversion bridge without expanding `mn_*` or
`stdlib/`. Designating `/ffi/` keeps confinement checkable.

### User documentation

[runtime-abi.md](runtime-abi.md); [buildout-libraries-concurrency.md](design/buildout-libraries-concurrency.md);
[examples/ffi/sqlite/README.md](../examples/ffi/sqlite/README.md);
[menard-spec.md](menard-spec.md) §2.7 / §2.15 (seam + FFI confinement).

---

<a id="d-2026-10-17-build-a" name="d-2026-10-17-build-a"></a>

## 2026-10-17 — Purpose, libraries, and `std/time` seam (Build A)

**Status:** current

### The decision

**Purpose.** Menard remains agreement-first (one compiler text, interpreter and
native, `bc0 == bc1`). The product lane expands toward Go/Deno/Bun-shaped
programs: command-line tools, network services, and libraries written in Menard
— without abandoning the fixed point or turning Menard into a general-purpose
systems language.

**Library stack.** Runtime ABI (`mn_*`) ≠ Platform API (`stdlib/`). Apps never
call `mn_*`. Native code must justify itself; Menard is the default. A small
runtime does not imply a small standard library: foundational formats and
protocols may live in `stdlib/` when implemented in Menard. Foreign C FFI is a
separate conversion layer, not the Runtime ABI calling convention.

**Seam amendment (ADR 27).** `extern` remains never `pub`. Seam modules
(`stdlib/sys`, `io`, `fs`, `proc`, **`time`**) declare `mn_*` only. Build B
adds `/ffi/` modules for non-`mn_*` foreign symbols (see the Build B entry
above). `std/time` may declare clock `mn_*` only (`mn_now_ms` in Build A).
Wall clock moves off `std/fs`.

Concurrency stays a non-goal in the specification until a later decision; the
architecture in `design/libraries-concurrency.md` is approved as implementation
direction but not ratified here.

### Why

Purpose and layering were settled in design review; Build A implements them in
the Platform API. Splitting the clock into `std/time` keeps filesystem metadata
(`mtime`) distinct from reading the OS clock and matches the Menard-first
placement rule.

### What remains

Enrich [runtime-abi.md](runtime-abi.md) as symbols grow. IANA time zones,
monotonic clocks, sockets, and concurrency ratification are later builds.

### User documentation

[menard-spec.md](menard-spec.md) §1 and §2.8.3 / §2.15; [stdlib.md](stdlib.md);
[runtime-abi.md](runtime-abi.md); [buildout-libraries-concurrency.md](design/buildout-libraries-concurrency.md).

---

<a id="d-2026-10-17-postfix-result" name="d-2026-10-17-postfix-result"></a>

## 2026-10-17 — Postfix `??` Result propagation rejected

**Status:** superseded by [2026-12-27 — Propagate with `?`, default with `??` (LANG-06)](#d-2026-12-27-lang-06)

### The decision

There is no postfix Result-propagation operator. Failure stays `match`,
`Result.and-then`, or `m ? d` (default only). A prototype of postfix `e ??`
(whitespace required; Result-only; rethrow `Err` from the enclosing
Result-returning function) was implemented end-to-end — lex, parse, print,
desugar, typer rewrite, host eval signal, docs, and adoption in `read.mnd` /
`sep.mnd` — then removed in full.

### Why it was turned down

The form only paid off in flat multi-step Result pipelines (especially after
adding Result-shaped `expect` for required punctuation). Most call sites were
single-step sugar for `| Err(e) -> Err(e)`. Usage concentrated in the
compiler; the guide already steered apps to `match` / `?`. Against that sat
a third Result idiom next to `?`, sequence-rewrite and Ok-wrap complexity in
the typer, and a host mid-block abort path. The net did not justify a
language feature.

### What remains

`m ? d` is unchanged: unwrap `Maybe` / `Result` with a default; on `Err` the
payload is discarded. Mechanical rethrows stay as `match` arms (or
`and-then`). Do not revive postfix propagate, unary `r?`, or a coalesce
spelled `??` without a new decision that overturns this one.

### User documentation

README, the guide, syntax, stdlib, and the specification do not describe
postfix `??` or list it as a future option. This file is the record.

---

<a id="d-2026-10-16-n-tuples" name="d-2026-10-16-n-tuples"></a>

## 2026-10-16 — Caml-style n-tuples (amends the multi-value match decision)

**Status:** current

### The decision

Flat product types `T1 * T2 * … * Tn` (`n ≥ 2`), literals `(e1, e2, …)`,
1-based projection `e.1`…`e.n`, and tuple patterns in `match`, `let`, and
parameters are part of the language. `*` binds tighter than `->`. Multi-scrutinee
`match (xs, ys)` stays allocation-free (`mmatch`); it is not a tuple literal.
A value of type `a * b` is matched with one scrutinee: `match (p) | (x, y) -> …`.

`std/pair` and the `Pair` record are removed. Helpers that lived on pairs move
to `std/tuple` over `a * b` (`map-fst`, `map-snd`, `map-both`).

### Why this shape

Multi-value match covered the compiler's nested decisions without a heap
product. Library code still needed a first-class product: list `zip`/`unzip`,
map entries, and letter tables. Nested `Pair` records paid a name and a
constructor for every site. A flat Caml product is the usual spelling, keeps
`(Int, Str) -> Bool` as a multi-argument function type, and shares the record
slot layout at runtime.

### What was rejected

- 1-tuples; Haskell `(Int, Str)` as a type spelling; turning constructor
  argument lists into implicit tuples; allocating on multi-scrutinee `match`.
- Keeping `Pair` as an alias of `a * b`.

---

## Decision index

The standing decisions, with their reasons and their costs. These are the load
bearing choices; everything in the specification follows from them.

| # | Decision | Reason | Cost if wrong |
|---|---|---|---|
| 1 | Infix surface, `cond` for laid-out tests, `if` for an inline value, one `.` for fields and qualified imports | A four-letter keyword lines the bar up with the guard; an inline test has no newline so it is parenthesized; `:` is already the type separator so cons is `::`; products are `a * b`, not owned by `Map` | Two readers must lower to the same core, or the fixed point fails |
| 2 | Statically typed | Types drive the showable/orderable/equatable checks and exhaustive matching | Larger typer |
| 3 | `Int` = 63-bit tagged, **one integer type** | The tag bit makes uniform one-word values possible, and is load-bearing for the collector too (§2.2, §4.3); narrow buys no speed, wide costs boxing; a second type doubles the ways the interpreter and the backend can disagree | Range limit; boxed `BigInt` eventually |
| 4 | `Float` boxed in a **`bytes` payload**, **no unboxed fields** | The payload is arbitrary bits, so it must never be scanned as slots; NaN-boxing would *narrow* `Int`; unboxing would break the collector's invariants (§4.3) | Allocation churn on float-heavy code |
| 5 | **Immutability, with exactly two reference types: `Ref` and `StringBuffer`** | Makes closure capture a copy; enumerating the exceptions keeps the rule checkable and keeps mutable state out of output | Two legal mutation paths to keep out of emission paths |
| 6 | No exceptions | Deletes `invoke`, landing pads, unwind tables | `Result` plumbing everywhere |
| 7 | **No macros, ever** | Macros tax every reader of every program; a closed syntax pays per idiom instead | ~dozen special forms implemented twice (interpreter and compiler); prelude duplication; generic diagnostics |
| 8 | **No language-level iteration order; order derived from the type** | Maps have no semantic order; determinism belongs to traversal, and deriving it from the type keeps `Map` free to be any implementation | Any non-derived emission breaks the fixed point |
| 9 | Shape-pointer headers with a **layout kind** and a **location** bit, no GC field maps | One source of truth for layout and variant tags; layout handles the even-non-pointer cases (code pointers, f64 payloads); location handles static objects; and one descriptor per constructor puts the tag in the descriptor rather than in the object | Fixed per-object overhead; collector must consult both axes |
| 10 | `alloca` + `mem2reg`, not statepoints | Removes dominance/phi reasoning entirely | Requires side-effecting root stores |
| 11 | Runtime in C, not self-hosted | Runtime is not the interesting problem | Two languages in the repo |
| 12 | Single-threaded, STW collector | Removes barriers, safepoints, atomics | No concurrency in v1 |
| 13 | **The reference interpreter is TypeScript on Bun, and it is the bootstrap host** | Types help; `bigint` gives exact integers; an oracle that shares no code with the backend can judge it; and running the compiler as stage0 needs no other compiler | Two implementations of the semantics to keep aligned; the interpreter must be fast and robust enough to run the compiler |
| 14 | No import cycles | Simpler module compilation order | Mild annoyance |
| 15 | **One compiler, written in Menard; the bootstrap is source-only** (§3.5) | A second compiler doubles every feature and needs its own agreement harness; interpreting the one compiler reaches the fixed point a stage earlier (`bc0 == bc1`) and makes one side of the gate the oracle | The interpreter is on the critical path of every bootstrap; bugs in the compiler's own logic are invisible to the gate, since both sides run the same source |
| 16 | **No caller-supplied ordering predicate in output paths** | It would be viral, silently omittable, and could let stages disagree | Less flexibility in presentation |
| 17 | **Determinism is four obligations** (order, identity, text, arithmetic), plus two weaker ones for I/O boundaries and seeds | Each fails silently and independently | Emission paths deterministic in order but leaking addresses or float spellings |
| 18 | **Showable, orderable and equatable are separate positive predicates** | The three restrictions differ; exclusions alone are undecidable by a reader | A `Ref` nested in an emitted record prints an address and breaks the gate |
| 19 | **`Int` arithmetic: only `+`/`−` are free on tagged words** | A naive tagged multiply is wrong but *deterministic*, so the gate cannot catch it | Silent wrong arithmetic that passes `bc0 == bc1` forever, because the compiler only multiplies small numbers |
| 20 | **The gate proves agreement, not correctness** | A bug in the compiler's own logic is present in both executions, and a miscompile the compiler's run never reaches is outside the comparison; either passes it every time | Over-trusting the bootstrap; skipping the oracle |
| 21 | **Type parameters are explicit and declared — never inferred** | Gives the abstraction without unification, generalization, HM diagnostics, or the value-restriction problem that `Ref` would force | More annotation at declaration sites; no `let`-polymorphism |
| 22 | **No Unicode normalisation, anywhere** | Equality and order must be over one representation or map key behaviour depends on spelling | Slightly surprising string equality for some users |
| 23 | **User nominal types take type parameters** | Shares all machinery with explicit function parameters; typer-only cost | No longer a "no generics" language, only a "no inference" one |
| 24 | **Tag-based precise collection, with layout kinds; no static GC field maps** | With type parameters no static map can exist; alternatives (monomorphization, dictionary passing) cost far more | Invariants become load-bearing; marking marginally slower; unboxing, `Byte` and general mutable arrays forbidden forever |
| 25 | **Two type views: canonical and display** | Aliases must never reach emitted bytes, but flattening them wrecks diagnostics | Two representations of types to keep straight |
| 26 | **Casing enforced: upper = type/constructor, lower = value** | Cheap, catches `Int`/`int`, makes signatures readable | A naming rule users cannot opt out of |
| 27 | **Private by default; `pub` to export**; `extern` never exported; confined to seam modules (`sys`, `io`, `fs`, `proc`, `time`, `sched`, `net`) for `mn_*`, or to `/ffi/` modules for non-`mn_*` foreign symbols | Keeps the module boundary real; Runtime ABI ≠ foreign FFI; checkable ambient vs FFI markers | ~50 lines of visibility checking, plus the confinement lint; open emit for FFI prototypes |
| 28 | **The surface is four tiers, with a placement rule** | Compiler-known iff it needs per-type synthesis; runtime-backed iff it needs mutation or an opaque representation **and the compiler is a client on a hot path**; else prelude | Adding an operation means knowing which tier it belongs to |
| 29 | **Aliases are nullary and transparent** | Parameters would make them type-level functions, i.e. the higher-kinded feature that is out | Cannot abstract over container shape with an alias |
| 30 | **`!` marks observable mutation only; the OS boundary is marked by `extern`, not by a name** | One glyph for two ideas meant neither was reliable, and `!`-for-purity was a gesture at effects the language refuses (no propagation, no effect system) | The convention covers one special form and four functions and is still unchecked; the ambient audit moves from a naming habit to a lintable module boundary |
| 31 | **`Map` requires orderable keys and is persistent** | Deterministic iteration by construction; value semantics preserved; deletes hash from the agreement surface | AVL in the runtime (~300 lines ×2); key order = `compare`; no `Ref`/`Fn` keys |
| 32 | **No `Byte` type; `Char` is a scalar value; `Str` is arbitrary bytes** | A `Byte` is a second integer type with the same agreement cost as `Int32`; bytes are small `Int`s with a documented range | Byte/character confusion is a documented-range question, not a type error |
| 33 | **`StringBuffer` is a built-in reference type** (§2.8.2) | It needs in-place mutation, and the compiler is its hot-path client; `Buf.take-str!` is free because `Str` and the buffer share one payload shape | ~200 lines of C and ~200 of TS, implemented twice; a second mutation path to keep out of output |
| 34 | **Copy-on-write after a non-destructive `Buf.to-str`** | A shared backing store means an append could otherwise mutate an immutable `Str` already held by a caller | One extra copy on the first append after a conversion; a rule the interpreter and the runtime must both implement |
| 35 | **Debug output is a separate printer — `dump` — writing only to fd 2, with no way to become a value** | Debugging needs to see `Ref`, `Fn` and `StringBuffer` contents, which `show` must refuse; isolation by *type*, not by convention, means a forgotten `dump` cannot break the fixed point | A sixth compiler-known intrinsic once `println` is counted; the loose policy in the derive engine; two kinds of text on stderr with opposite determinism rules |
| 36 | **Menard has no `null`; the empty word is an allocator sentinel, not a value — kept, and paired with an *asserted* no-partial-publication discipline** | Filling an object's fields may allocate, so the collector can run mid-construction; without a distinguished word an unwritten slot holds a stale pointer or an even non-pointer, traced silently in every native build. The word converts that into a wasted read; the discipline — and its heap-verify assertion — is what stops the collector *depending* on it | One extra test in the marking loop; one `memset` per recycled object; one non-value word in the representation that must be kept out of the language, out of output, and out of the debug printer |
| 37 | **Process spawning is admitted, in argv-vector form only; shell strings and `fork` are refused permanently** | The build driver must be Menard, or the language's own integration test lives in a shell script; argv is data the compiler can see and check, whereas a shell string is unbounded ambient state in one string; and `fork` copies a GC's heap and collector state | ~310 lines implemented twice; a `SpawnError` taxonomy to keep aligned; a non-hermetic test tier; one more way for a path to reach the artifact |
| 38 | **Literals and nullary constructors are static objects; layout and location are separate axes** | A literal or a nullary constructor is a constant of the program, so allocating it at each evaluation is pure waste — and for `Str`, which is not interned, "each evaluation" means each loop iteration. Making the pool static deletes the allocation rather than optimising it; splitting location from layout is what lets a `bytes` object be static and lets a nullary variant be header-only | ~60 lines of compiler for the pool; two new determinism obligations (dedup and emission order); a layout/location pair to keep straight; and the invariance rules of §2.2.1 must hold |
| 39 | **`print` / `println` are variadic stdout emitters: `Str` raw, other showables via `show`; no auto-newline on `print`** | Quoting every `Str` through `show` made hello-world and IR-shaped stdout unusable via `print`; bare `Str` bytes plus explicit `print(show(x))` when quotes are wanted keeps `show` injective and `write` as the arbitrary-fd primitive | Special variadic typing; six intrinsics; callers who wanted the old always-show behaviour must wrap with `show` |
| 40 | **The compiler emits LLVM bitcode (`.bc`), never textual `.ll` as the product** | Textual IR is a second spelling of the same module and invites non-determinism (whitespace, type printing); bitcode is the binary artifact the gate and the driver consume; `llvm-dis` stays a debug aid only | A Menard bitcode writer (~subset of LLVM encoding) must stay deterministic and in sync with the pinned LLVM/clang |
---

<a id="d-2026-10-15-registration" name="d-2026-10-15-registration"></a>

## 2026-10-15 — Registration, re-export, named patterns, multi-value match

**Status:** current
**Open:** the product / `Pair` rejection in this entry was reversed by [2026-10-16 — Caml-style n-tuples (amends the multi-value match decision)](#d-2026-10-16-n-tuples); registration, re-export, named patterns, and allocation-free multi-scrutinee `match` remain as decided here.

### The decision

Five surface and typing changes, and no new value.

A module registers every `type` and `record` name before it parses fields or
payloads. A record may mention itself, and two declarations in one file may
mention each other. A second definition of the same name is an error. The
empty `type Ast =` stub is not a way to reserve a name.

A `pub` signature may name a builtin, a type this module publishes, or a public
type it imports. It may not name a nominal this module declares and does not
publish.

`pub` may prefix a bare import. `pub import path` re-exports every public name.
`pub import path (A, B)` re-exports those names, and a type re-exports its
constructors. `as` and a name list do not combine. A repeated re-export is
allowed. Any other duplicate `pub` name is an error.

A record pattern may name the fields it binds. Omitted fields are wildcards.
A bare name binds a local of that name. There is no rename.

`match` takes a comma-separated list of scrutinees. Each arm pattern is a
parenthesized list of the same length. Desugar peels the leftmost pattern and
groups arms by constructor, then matches the rest. A wildcard or a binding is
copied into every group, so a later arm is not hidden by an earlier
non-exhaustive inner match. `when` stays on the innermost arm. No tuple value
is built, and `(Int, Str) -> Bool` stays a function type.

### Why this shape

The compiler's own source was paying for the missing forms: empty type stubs,
`pub alias Ast = Ast` on every module that mentioned `Ast`, one-field
functions standing in for `sp.start`, and a match nested inside a match
wherever two values were decided together. Registering names first is what
`record Env[v] { parent: Maybe (Env v) }` in §2.3 already describes. Letting a
public signature name an imported public type removes the alias that existed
only to satisfy the checker. `pub import` is the same idea for a module whose
callers need the name, which is `std/fs` and `IoError`. Named fields and a
multi-value `match` are sugar over the patterns and the exhaustiveness check
the language already has. An n-tuple type was turned down at the time: the
matches that earned the syntax did not need a value. That rejection was
reversed on 2026-10-16 — see the dated entry above — once library code still
needed a first-class product.

### What was rejected

- `field: local` renames in a record pattern.
- `pub` on `extern`, and `pub import path as Name`.
- Growing the exhaustiveness checker with a product lattice for multi-scrutinee
  match. Grouping keeps each nested match exhaustive exactly when the source
  match is. (A *value* of product type has its own single-constructor check.)

<a id="d-2026-10-10-pipe" name="d-2026-10-10-pipe"></a>

## 2026-10-10 — Pipe operator `|>`

**Status:** current

### The decision

`|>` is syntactic sugar, erased before typechecking. The right-hand side is a
call, and the left-hand value is appended as its last argument. A chain is
left-associative and binds looser than `||`. A bare name, including a
projection written without parentheses, is a desugar error. There is no `<|`,
no currying, and no placeholder argument.

`std/string` takes the subject string last (`starts-with(prefix, s)`,
`drop(n, s)`, `split(sep, s)`, `index-of-from(sep, i, s)`), matching the
data-last order `List`, `Result`, and `Maybe` already use. The start index of
`index-of-from` stays between the separator and the string, so a pipe fills
only the string: `s |> String.index-of-from(sep, i)`.

### Why this shape

Menard functions take a flat argument list. Elm's `x |> f` meaning `f x`
needs currying, which this language does not have, so the right-hand side has
to be a call whose parentheses show the arguments already filled. Last-argument
insertion is the slot `List.map`, `List.filter`, `List.fold`,
`Result.and-then`, and `Maybe.with-default` already leave open. A hole such
as `String.drop(_, n)` would be a second calling convention.

### Cost

Both readers lex, parse, print, and desugar the operator. Call sites of the
string functions change argument order. A non-call on the right is
`E_DESUGAR_PIPE` (`pipe expects a call`).

---

<a id="d-2026-10-10-map-literals" name="d-2026-10-10-map-literals"></a>

## 2026-10-10 — Map literals and `?`

**Status:** current
**Amended:** the `?` rule is superseded by [2026-12-27 — Propagate with `?`, default with `??` (LANG-06)](#d-2026-12-27-lang-06); map literals stand.

### The decision

`{}`, `{k => v, …}`, and `{...m, …}` are map literals. `=>` is the entry
separator. A spread may sit in any position. Entries apply left to right
and a later entry keeps the key. Each spread expression is evaluated once
and merged by walking `map-keys`. The literal lowers to `map-new`,
`map-set`, `map-get`, and `map-keys` before typechecking. There is no map
pattern. `{}` is the empty map; a block still needs an expression.

`m ? d` unwraps a `Maybe` or a `Result`. It associates to the right and binds
looser than `|>`, so `xs |> List.head() ? 0` unwraps the piped value. The
typer leaves `(? m d)` through desugar and rewrites it to one `match`
(`Some`/`None`, or `Ok`/`Err(_)`). On `Err`, `d` runs and the error payload
is discarded. There is no unary `r?` propagation. `with-default` stays the
eager function. `to-maybe` remains for explicit erasure when a `Maybe` is
needed downstream.

### Why this shape

A map is built far more often than it is matched, and `map-set(map-set(map-new(), …), …)`
is the same noise list brackets removed. `=>` is free in expressions.
`->` stays the arrow. `{` can still open a block, because a block never
starts with `...` or an expression followed by `=>`.

`?` exists because `with-default` evaluates both arguments. The short
circuit is the whole operator. A `match` evaluates the scrutinee once and
leaves the default in the missing/`Err` arm. Putting `?` below `|>` makes
the pipe's result the `Maybe` or `Result`.

### Cost

Both readers lex, parse, print, and desugar the two forms. Precedence
numbers move up one to make room for `?` under `|>`. The four map
intrinsics are builtin schemes. A program can name `map-new` directly.
Unary Rust-style `r?` error propagation is deliberately out of scope:
`?` only supplies a default, never rebinds or rethrows an `Err`. A later
postfix `??` rethrow prototype was built and rejected — see the
2026-10-17 entry above.

---

<a id="d-2026-10-09-string-escapes" name="d-2026-10-09-string-escapes"></a>

## 2026-10-09 — String-literal escapes (Kestrel's set, adapted)

**Status:** current

### The decision

A `Str` literal decodes `\\`, `\"`, `\n`, `\r`, `\t`, and `\u{` hex `}` (one
to six hex digits). `\u{…}` is one Unicode scalar encoded as UTF-8. A
surrogate or a code point above `U+10FFFF` is a lexical error. Every other
byte between the quotes is copied unchanged. `$` is not special. `show`
still escapes only `\` and `"` and emits every other byte raw.

### Why this and not the rest of Kestrel

Kestrel's escape set is what a source literal needs in order to name the
non-printable bytes. The rest of that encoding does not fit a Menard `Str`:

- **No interpolation.** Kestrel strings are templates (`$x`, `${…}`). A
  Menard string is data. `$` stays a byte.
- **Raw bytes stay legal.** Kestrel rejects a raw newline because its
  strings are UTF-8 text. A Menard `Str` is an arbitrary byte sequence, and
  the reader has to be able to spell every sequence, including NUL and
  invalid UTF-8. `\u{…}` cannot spell a non-scalar byte, so it is an
  additional spelling, not a replacement for raw bytes.
- **Surrogates are rejected.** Kestrel's JavaScript lexer can keep a lone
  surrogate in a UTF-16 string. Menard has no encoding for one: `Char` is a
  scalar, and `\u{…}` writes UTF-8. `U+D800`–`U+DFFF` is a lexical error,
  the same exclusion that makes `String.from-char` total.
- **`show` stays raw.** The canonical spelling has to be total on invalid
  UTF-8. Emitting `\n` / `\u{…}` from `show` would drop that. Source escapes
  and the `show` spelling are different jobs; several source spellings may
  denote one byte string, and `show` remains the single spelling.

### Cost

Both readers accept the same escapes and reject the same ones. A program
that wrote `\` followed by anything other than `\` or `"` was already a
lexical error, so no existing literal changes meaning.

---

<a id="d-2026-10-04-cond-pair" name="d-2026-10-04-cond-pair"></a>

## 2026-10-04 — `cond`, projection, and `Pair` (amends ADR 1)

**Status:** current
**Open:** `Pair` / product spelling was replaced by [2026-10-16 — Caml-style n-tuples (amends the multi-value match decision)](#d-2026-10-16-n-tuples); `cond`, inline `if`, `::`, and `.` projection remain as decided here.

### The decision

`cond` is the laid-out conditional. `if` is the inline value, written
`if (test) -> then | else`. Both lower to the nested core `(if test then else)`.
The one-column bar rule is gone. `::` is right-associative cons, in
expressions and in patterns, because `:` is already the type separator.
`.` is field projection on a record and export selection on `import path as Name`.
There is no method call. `Pair` lives in `std/pair`, not in `std/map`.

### Why

A multi-arm `if` whose bars sat one column past a two-letter keyword did not
line up, and a test without a newline had no place to end. `cond` is four
letters so a two-space bar sits under the word and the guard starts in the
column after it. Parentheses end an inline test. One `.` covers a field and
a module alias; name resolution decides which, so the call stays a call.
`Map` was the wrong owner for a pair that lists and maps both use.

### Cost

Both readers, both printers, both typers, and both module loaders move
together. Every `.mnd` file that used the one-column `if` or `Cons(...)` as
its spelling moves with them. A qualified import does not merge its values
into the unqualified environment.

---

<a id="d-2026-10-03-infix" name="d-2026-10-03-infix"></a>

## 2026-10-03 — Infix surface (ADR 1)

**Status:** superseded by [2026-10-04 — `cond`, projection, and `Pair` (amends ADR 1)](#d-2026-10-04-cond-pair)

### The decision

Source is the surface in `docs/syntax.md`: `let` for declarations, `{ }` for
blocks, infix operators with whitespace on both sides, and layout for `cond`,
`match`, and `type`. `if` is the parenthesized inline form. Both front ends
lower that surface into the same core heads. There is no second reader for an
older spelling. The 2026-10-04 entry amends the conditional, projection, and
`Pair` parts of this decision.

ADR 1 in the index is this decision. It replaces the earlier choice of a
parenthesized surface with no operators.

---

<a id="d-2026-09-25-llvm-bitcode" name="d-2026-09-25-llvm-bitcode"></a>

## 2026-09-25 — Compiler product is LLVM bitcode (ADR 40)

**Status:** current

### The decision

The Menard compiler’s compared and linked artifact is **LLVM bitcode** (`.bc`).
It does **not** emit textual LLVM IR (`.ll`) as the product. The agreement gate
is `bc0 == bc1`. Human-oriented textual dumps (`llvm-dis`, `--dump-after`) are
allowed only as non-compared diagnostics.

Adds ADR 40; amends §3.1, §3.4, §3.5, §5 and related wording that previously
said `ir0 == ir1` / “emit LLVM IR”.

### Why

Phase 2 needs a binary code generator: a pretty-printed `.ll` is not a stable
binary encoding and is the wrong object for a byte gate. Bitcode keeps §3.4’s
naive LLVM lowering and clang linking while replacing only serialization.
Rejected: hand-rolled machine code / ELF (out of finishability); emitting `.ll`
and shelling to `llvm-as` (reintroduces text as the source of truth).

### Cost

A bitcode writer in Menard for the instruction subset Menard lowers to; CI must
pin clang/LLVM and validate `.bc` with the toolchain without treating `llvm-dis`
output as golden unless encoding variance forces it.

---

<a id="d-2026-09-25-print-println" name="d-2026-09-25-print-println"></a>

## 2026-09-25 — `print` / `println`: bare stdout, ADR 39

**Status:** current

### The decision

`print` and `println` take **zero or more** arguments and write to fd 1:

- each `Str` is emitted as **raw bytes** (no quotes);
- every other argument must be **showable**; its `show(…)` bytes are written;
- `print` adds **no** newline; `println` appends one `0x0a` after the args
  (`println()` alone writes just that newline).

`show` is unchanged (still quotes `Str`). `write` remains raw bytes to an
arbitrary fd. Adds ADR 39; amends the §2.8.1 intrinsic set to **six**.

### Why

The previous rule — `print` = always `show` then write — made ordinary messages
and any stdout that must be byte-exact (including the shape of IR) wrong by
default: `print("Hello, world!")` produced `"Hello, world!"` with quotes. The
fix needed was already named in §2.15 as `write`; elevating bare `Str` emission
onto `print` / `println` for **stdout only** keeps the common path short without
collapsing `show`'s injectivity.

Rejected alternative: `Str`-only print (option A). Accepted: option B — non-`Str`
showables still go through `show`, so `print(42)` and `print("x=", 1)` work.

### Propagated

§2.5, §2.8.1, §2.12 (Showable clients), §2.15 tier table and rule 1, `!` table.

---

<a id="d-2026-09-25-static-objects" name="d-2026-09-25-static-objects"></a>

## 2026-09-25 — Static objects: literals and nullary constructors

**Status:** current

### The decision

> *"for me, str literals are static object rather than a heap allocated object.
> This usually has a positive gc impact. Same with the `None` singleton."*

Accepted for both, and generalised. Adds ADR 38; amends ADR 4 and ADR 9.

### The GC framing is right, and it understates the win

He is correct that this is good for the collector. But the gain is not collector
throughput — it is **allocation deletion**, and the two are not the same shape:

> `Str` is not interned, so without this **every evaluation** of a literal
> allocates. `String.concat("foo", x)` in a loop allocates `"foo"` on every
> iteration.

A literal is a constant, and a constant that is rebuilt on every evaluation is
the purest form of waste. The same holds for a nullary constructor: `None` is
returned by every failed lookup in `Map.lookup` and `arr-nth`, which in a compiler
is a hot path. (Surface spelling is the bare name — LANG-07; the call form
`None()` is an error.)

So the reason to record is: **a compiler's most frequent allocations are its
constants**, and static objects remove them from the allocation path entirely
rather than making them cheaper to collect.

### Generalised, and the generalisation is free

The decision as stated covers `Str` literals and `None`. It costs nothing to take
the whole class, and each extension has the same justification:

| Made static | Why it is the same argument |
|---|---|
| `Str` literals | The stated decision |
| **`Float` literals** | A `Float` is boxed (ADR 4), so a float literal is currently an allocation per evaluation, exactly like a string literal |
| **Interned `Sym` names** | Already static in substance — the spec described them as "immortal" objects holding name bytes. This decision makes the description honest |
| **Every nullary variant constructor** | A constructor with no payload is a constant. `None` is just the one that appears most |

The last entry is worth stating carefully, because it is the one that could have
gone wrong:

> Because every value is one word and no operation consults per-type metadata —
> types are erased — `(Maybe Int)` and `(Maybe Str)` have identical layout, so
> **one static `None` serves every instantiation**.

No specialisation, no per-instantiation singletons, no interaction with §2.8.4's
instantiation machinery. `(Empty)`, `(NotFound)`, `(Permission)` and every
payload-free constructor of a user variant come along for the ride. Note the
benefit this gives §2.15: the error paths of `spawn` and `IoError` are now
allocation-free.

### The hole this surfaced, which is the real finding

Working out where `Float` literals belong exposed a defect that had nothing to
do with the static pool:

> The specification said `Float` is "heap-boxed" but **never said which layout
> kind the box has**. Read as `ordinary`, its word slot holds an f64 bit pattern —
> and f64 bit patterns are very often even, non-zero words. `1.0` is
> `0x3FF0000000000000`. `2.0` is `0x4000000000000000`. `0.5` is
> `0x3FE0000000000000`.

Under `ordinary` layout, the collector's rule — "odd → skip, empty word → skip,
even non-zero → trace" — would have traced each of those as a **pointer to an
object that does not exist**. Not a rare edge case: essentially every convenient
float value. A crash, or silent retention, *identically in every native build*
and never in the interpreter, which has no heap — and since the compiler barely
touches floats, §2.14's gate would have been blind to it.

**The fix is one line and it was already licensed by the specification.**
Invariant 4 said byte payloads "are not words in slots at all; they are the bodies
of `bytes`-kind objects". A boxed `Float`'s f64 is exactly that: **a `bytes`
payload**. `Float` joins `Str` and a `StringBuffer`'s backing store.

This is the **third appearance of the same class of error** — the tag bit is
necessary but not sufficient:

1. v0.5's "even means pointer" ignored a closure's code pointer and an interned
   symbol (fixed by shape kinds, v0.5.1);
2. v0.5.4's restatement made the empty word the third case, and found that
   `mn_root_push` must initialise the slot;
3. this one, where an f64 payload is a fourth kind of even word that must not be
   traced.

Recorded because the pattern is now unmistakable: **every value that occupies a
slot without being a Menard value is a place where the collector must be told
what it is looking at.** The lesson from v0.5.1 — "any future non-heap even word
in a slot is a new case of the same bug" — was written down and then not applied
to the one type already in the representation table.

### The two axes, which the enum could not express

The static pool forced a restructure that is really a simplification. The old
four-value shape kind conflated two independent questions:

| Old kind | Layout | Location |
|---|---|---|
| `ordinary` | word slots | heap |
| `closure` | skip slot 0 | heap |
| `bytes` | no slots | heap |
| `immortal` | (borrowed `ordinary`'s) | static |

`ordinary`, `closure` and `bytes` are *layout*; `immortal` is *location*. One
enumeration could not express an interned symbol name — a `bytes` object that is
also static — and it could not express the objects the static pool now contains
(`bytes` + static literals, `ordinary`-header-only + static `None`).

So: **layout is the kind; location is a bit.**

| Layout kind | Collector rule |
|---|---|
| `ordinary` | odd → skip, empty word → skip, even non-zero → trace |
| `closure` | skip slot 0, then as `ordinary` |
| `bytes` | scan nothing |

| Location | Rule |
|---|---|
| heap | traced; swept when unmarked |
| **static** | a leaf: not traced, not marked, never swept, never written |

**The location bit also removes a temptation.** A collector with a `static`
category is one address-range test away from "is this pointer mine?" — the
classic trick that makes a collector depend on its own address layout and breaks
the moment it becomes a copying collector. Because the answer is in the
*descriptor*, the runtime never needs to ask about addresses, and the collector
stays free to move objects later.

### The tag word, removed

A nullary variant has no payload, so its **tag would be its only word slot** — and
its layout would then decide whether the collector scans a constructor tag. That
is the same class of question as the f64, arriving from a different direction.

It turns out not to be a question at all. The shape descriptor **already** carries
the constructor tag, and with one descriptor per constructor the inline tag word
is redundant. It is therefore dropped:

- a **nullary variant is header-only** — a single word;
- `match` switches on the descriptor's tag, or compares shape pointers directly
  for nullary cases;
- and **every variant object saves a word**, which matters because every `Ast`
  node is a variant.

**Accepted cost:** one extra load per `match` (header → descriptor → tag), which
LLVM usually hoists or folds. Taken in exchange for the word, and for the
disappearance of a layout question that had no good answer.

### Deduplication and emission order are determinism obligations

This is the consequence most likely to be missed, because it looks like an
optimisation. It is not:

> If the pool's contents or order depended on anything that differs between the
> interpreter and the runtime — a container's iteration order, an address — then
> stage0 and stage1 would emit different IR and the **gate would fail with no
> compiler bug behind it**.

Two static objects with the same bytes are interchangeable, so an implementation
may either keep both or merge them — but *which* it does is part of the program
image. The rule is therefore canonical rather than optional:

> **Deduplicate by byte content; emit sorted by byte content.**

Sorting is chosen because it is total, cheap, byte-defined, and shrinks the
image — and because "sorted" is a property a reader can check, where
"first-encountered in a deterministic traversal" is a property only its author
can check. §3.6 gains a row (obligations O and I), §3.7 gains a golden-test
layer, and §3.8 notes that a pool divergence shows up as a diff of two literal
lists — the same technique as the pass dumps, one level down.

### Two rules stated outright rather than left to be discovered

**Static-ness is invisible to the language.** No operation may distinguish a
static `Str` from a heap one, a literal from a computed value, or a static
nullary constructor from a freshly built one. There is no address comparison and
no `is-static`, and §2.16 forbids `dump` from reporting it — fd 2 is not an
excuse, because the point of the rule is that *no operation may notice*. This
invisibility is what makes deduplication safe in the first place: if two
occurrences of `"foo"` could be told apart, merging them would be a semantic
change.

It also falls out of ADR 18, which is why it needed no new predicate work: `Str`
equality and order are defined on bytes (§2.3), and a nullary constructor
compares on the descriptor's tag. A static literal and an equal heap `Str` were
already indistinguishable to `show`, `=` and `compare`. The rule states what was
already true rather than adding a constraint.

**A `StringBuffer` never adopts static storage as writable.** Its backing store is
always heap-owned. The existing copy-on-write rule (ADR 34) already implies this,
since sharing forces a copy before the next in-place write — but it should be
said, because `.rodata` is not writable and a "helpful" optimisation that pointed
a buffer at a literal would be a fault rather than a slowdown.

### A fence, so the pool cannot quietly grow words

No static object holds word slots. Everything in the pool is `bytes`-kind or a
header-only `ordinary`, so this is true by construction. If a static object with
word slots is ever wanted, the invariant *a static object's slots hold only
immediates, the empty word, or other static objects* becomes required, and must
be asserted in heap-verify. Stated now because the alternative is discovering it
the way the f64 was discovered.

### What was considered and rejected

- **Interning `Str` instead of making literals static.** Tempting, since `Sym` is
  already interned, but it changes `=` from "bytes" to "bytes, and here is a
  lookup" — an observable difference in cost, a hash table on the runtime's
  critical path, and a new interpreter-versus-runtime agreement requirement on
  the hash. Static
  literals get the allocation win with none of that.
- **Leaving `Float` literals heap-allocated** while making string literals
  static. Rejected as inconsistent: a boxed `Float` literal has exactly the same
  allocation profile as a `Str` literal, and the `bytes` payload fix was needed
  regardless.
- **A per-instantiation `None` singleton**, or specialising the representation so
  that `None` is a tagged immediate. Rejected: uniform one-word values mean one
  static `None` already serves every instantiation, and a special representation
  would be a second axis on which the interpreter and the backend could diverge,
  for no gain. (This also finally
  closes the v0.5.4 question: a **null-as-`None`** encoding buys nothing beyond
  the singleton, and the singleton now exists.)
- **Keeping the inline constructor tag** for the sake of one fewer load on
  `match`. Rejected: the descriptor already holds the tag, so the word was
  redundant; and a nullary variant's untagged word would have been a collector
  question with no good answer.

### Propagated

§2.2 (representation table; invariants 2–4 restated for static objects and
8-alignment; `Float` as `bytes`), §2.2.1 (rewritten as layout + location + the
static pool; the open question from v0.5.4 now answered), §2.3, §2.4 (`match`
lowering), §2.8.1, §2.8.2 (buffer storage is heap-owned), §2.8.4, §2.10, §2.11.I,
§2.11.O, §2.13, §2.14, §2.15, §2.16, §3.1, §3.2, §3.3, §3.4, §3.5, §3.6, §3.7,
§3.8, §3.9, §3.10, §4.1, §4.2, §4.3, §4.4, §5, §6, §7, §8, §9.

Sizing moves by ~60 lines: the pool itself, written once, in the compiler. The
interpreter needs none — it treats literals as ordinary values, which is exactly
the invisibility rule. **Correction (DOC-02, 2026-12-27):** the speculative
totals originally recorded here are withdrawn; see
[menard-spec.md](menard-spec.md) §7 for the measured snapshot and commands.
The runtime column does not grow — recognising the location bit is a branch, not a
subsystem — and the *machine* work falls, which no line count records.

**The one question this leaves open** is whether the static pool should be
size- or position-limited in any way; it currently has no bound beyond the source
text, which is the right default but should be revisited if a generated source
ever produces a very large pool.

---

<a id="d-2026-09-25-spec-rewrite" name="d-2026-09-25-spec-rewrite"></a>

## 2026-09-25 — The specification is rewritten as a specification

**Status:** current

### The instruction

> *"I would like you to rewrite the spec to be 'this is the specification'
> rather than a dialogue with oneself referencing version changes. Just the
> latest will do and the intellectual path to arrive at this point can be
> dropped. Please rename the current file to menard-spec-draft.md and the updated
> to menard-spec.md. I am happy that decisions.md contains all the decision
> points to get to this final result."*

### What changed, and it is a change of *kind*, not of content

Every normative statement survives. What is removed is the apparatus of a
document arguing with its own past:

- **§11 Revision history** — deleted outright. The dated entries below are its
  proper home, and they are more complete than it was.
- **The §6 decision log** — moved here as the decision index above, where it
  belongs. The specification no longer cites `ADR` numbers, which is the point:
  a specification should be readable on its own.
- **"An earlier draft said X"** — there were roughly a dozen such passages, in
  §2.2.1, §2.8.1, §2.8.2, §2.8.4, §2.9, §2.11, §2.11.O, §2.12, §2.15, §2.16 and
  §4.3. Each is replaced by the rule or the reason stated directly. Where the
  *reason* was the residual value — "the tag bit is not a sufficient
  classification rule", which was once a correction — it is kept as a
  forward-looking statement rather than a confession.
- **The operator's voice** — quoted questions and my answers to them are gone
  from the specification; the answers are now simply the text. They remain in
  the dated entries here, which is where a record of a conversation belongs.
- **"Vera's finding 2 in a new dress"**, "which an earlier draft missed", "the
  honest amendment", "this section was missing" — all removed.
- **One behavioural statement was *strengthened* while de-historicising it.**
  §2.11.B previously said the obligation "is now governed by a structural marker
  rather than a naming one"; it now states the marker rule without the temporal
  "now".

### What is *not* lost

The two things most at risk in a rewrite of this kind, and where each now lives:

- **The rejected alternatives.** Every "considered and rejected" passage is kept
  verbatim in substance — `MutBytes`, the `Debug` value type, `--no-debug`
  elision, a naming prefix for ambient functions, marking only ambient writes,
  shell strings, `fork`, monomorphization, dictionary passing, call-site ordering
  predicates. A specification is more useful for saying what it is *not* than
  for saying only what it is, so these stayed.
- **The open question** about `Str` literals and the `None` singleton (§2.2.1)
  was retained at the time, marked as unresolved rather than as a flag on a
  revision. It was answered later the same day — see the entry above.

### The file layout

| File | Role |
|---|---|
| `menard-spec.md` | **The specification.** Present tense, no versions, no history. |
| `menard-spec-draft.md` | The frozen v0.5.x working draft, with its revision history and decision log intact. Reference only. |
| `decisions.md` | This file. Decision index, dated entries, unresolved questions. |

The draft is kept rather than deleted because the two documents answer different
questions: the specification says *what Menard is*, and the draft records *how it
got there*. The draft is frozen — it will not be updated, and where it disagrees
with the specification it is wrong.

### A note on the mechanism

The rename could not be done with `mv`: `run-bash` executes in a container whose
`/workspace` is a different, empty virtiofs mount from the one the file tools
read and write. The draft was therefore created by reading the old file and
writing it back under the new name, byte for byte, and the specification was
written fresh. Worth recording because it is a property of the environment, not
of the project, and the next person to reach for a shell here will hit it too.

---

<a id="d-2026-09-25-v0-5-6" name="d-2026-09-25-v0-5-6"></a>

## 2026-09-25 — v0.5.6: `!` marks mutation only; `extern` marks the OS

**Status:** current

### The question

> *"I think the `!` syntax on library calls is looking a little strange. Do we
> need it? Should we perhaps limit the `!` suffix to memory state changes rather
> than environment updates?"*

Yes to the second half, and the first half answers itself once you see what was
wrong.

### The conflation (ADR 30, rewritten)

v0.5.5 gave one suffix to two different ideas:

| Was marked `!` | The idea |
|---|---|
| `set!`, `Buf.append!`, `Buf.clear!`, `Buf.take-str!` | **Mutation of a value reachable from an argument** |
| `print!`, `write!`, `dump!`, `read-file!`, `exit!`, `spawn!`, … | **Any contact with the outside world** |

`!` now marks the first and only the first. Precisely:

> `!` marks a call that changes state the caller can still observe afterwards:
> mutation of a value reachable from an argument. *Observable* is the operative
> word — memoisation the caller cannot see does not qualify (`Buf.to-str`), and
> neither does talking to the operating system, because a stream is not a value
> you hold.

### Why this is the original meaning, and what v0.5.5 had added to it

Scheme's `!` is mutation: `set!`, `set-car!`, `string-set!`. There is no
`display!` and no `read-char!` in Scheme. So v0.5.5 had *extended* the convention
from mutation to **purity** — which is the territory of an effect system, the
feature §1.3 refuses.

**The irony is worth recording, because it is the real diagnosis.** The spec
refused effect systems and then used its one marker to gesture at effects. That
gesture could never be completed: the convention does not propagate, so a
function calling `print` is not itself marked, and a reader of a call to that
function learns nothing. So `!` was carrying a meaning it could not deliver — a
half-made promise about purity sitting beside a complete one about mutation.
Withdrawing the half is the fix, not a compromise.

### The payoff is a pair the spec already cared about

`Buf.to-str` **loses** its `!`; `Buf.take-str!` **keeps** it.

That is exactly the distinction a reader needs — *who owns the backing store?* —
and it is precisely the distinction a blanket marker destroyed by marking both.
This is ADR 34's copy-on-write rule and the v0.5.2 exchange about consuming
versus non-destructive conversion, now visible in the names rather than only in
the prose. Three revisions of argument about `Buf.to-str!` versus `Buf.take-str!`
were, in retrospect, an argument about the `!` rule.

The full population of `!` in the language is therefore **one special form and
four functions**. Applying the rule is a decision about five names rather than a
judgement call on every I/O call — which matters, because the rule is still not
checked.

### What replaces it at the boundary: `extern`, confined by module

The one genuinely useful thing the old marker did was name the §2.11.B boundary —
*this can reach outside the fixed point*. That is now carried by a mechanism that
already existed:

> Every ambient operation is an `extern`-backed wrapper, and `extern` bindings are
> confined to `stdlib/sys.mnd`, `io.mnd`, `fs.mnd` and `proc.mnd`.

So the boundary is **structural and enforceable** where the convention was
neither. A module cannot reach `write(2)` without importing the module that
declares it, and a CI lint can refuse an `extern` — or an import of those four —
anywhere else.

**What is lost, stated plainly:** one-glyph greppability for "can touch the
outside world". **What is gained:** the audit moves from a naming habit that
nobody checks (ADR 30 says so explicitly) to a module boundary the compiler
checks and a lint can enforce. That trade is why the answer is yes rather than
"it's a matter of taste". §2.11.B, §3.6 and §9 were restated accordingly.

### Two alternatives, considered and rejected

- **Mark only ambient *writes*** (keep `!` on `write-file`, drop it from
  `read-file`). Rejected as **backwards for this project**: the fixed point's
  hazard is an *input* reaching an output, so `read-file` is the live threat,
  while `write-file` is how the compiler does its job. Marking writes and not
  reads gets the threat model exactly inverted.
- **A naming prefix** (`io-print`, `sys-write`). Rejected as visual noise on a
  large fraction of the compiler's statements, when the module boundary already
  carries the same information in a form the compiler checks.

### A consistency fix that falls out

`panic` is a special form and was never marked. `exit!` is a seam function and
was. They are the same kind of operation — the program stops — and under the new
rule neither is marked. A one-glyph rule with two meanings produced an
inconsistency between two operations of the same kind; a rule with one meaning
does not. (Still true after the static-objects change: neither is marked, and
neither is a static pool member.)

### Propagated

§2.1 (hygiene rule kept, meaning reduced), §2.5, §2.7 (`extern` confinement),
§2.8.1 (none of the five intrinsics is marked), §2.8.2 (the buffer table now
shows which operations mutate), §2.8.3, §2.10, §2.11.B, §2.13, §2.15 (two
markers, ten spawn rules, six seam rules, `IoError`), §2.16, §3.6, §3.7, §3.9,
§3.10, §7 (ADR 27 and ADR 30), §6, §8.

Renames: `print!`→`print`, `write!`→`write`, `dump!`→`dump`,
`read-file!`→`read-file`, `write-file!`→`write-file`, `append-file!`→
`append-file`, `read-stdin!`→`read-stdin`, `list-dir!`→`list-dir`,
`getenv!`→`getenv`, `exists!`→`exists`, `remove!`→`remove`, `rename!`→`rename`,
`exit!`→`exit`, `spawn!`→`spawn`, `spawn-capture!`→`spawn-capture`,
`Buf.to-str!`→`Buf.to-str`, `find-on-path!`→`find-on-path`. Unchanged: `set!`,
`Buf.append!`, `Buf.append-byte!`, `Buf.clear!`, `Buf.take-str!`,
`Buf.append-show!`.

**Sizing unchanged** — the change removes a suffix and moves a boundary marker
onto a mechanism that already existed.

### A sequencing note the operator raised at the same time

> *"As soon as the compiler has been completed, I can then use Menard to build
> project tooling. That will be the best thing ever :-)"*

True, and slightly pessimistic. **Phase 1 is the interpreter, and phase 2 writes
the compiler on it** — the compiler runs as stage0 long before it runs natively.
So anything written in Menard — prelude libraries, a formatter, a test runner,
`find-on-path`, span handling — can be written and tested on the interpreter
before a native binary exists. The oracle *is* a Menard runtime. Even the driver
runs there once the interpreter can spawn; what lands at the end of phase 3 is
its *native* build, as an acceptance test. Recorded in §5 so the plan reflects
it.

---

<a id="d-2026-09-25-v0-5-5" name="d-2026-09-25-v0-5-5"></a>

## 2026-09-25 — v0.5.5: `exec` is admitted, in argv form

**Status:** current

### The correction

> *"Not sure that we can exclude exec. The language will need to be able to
> compile and run programs. It uses exec for this. I would like to have a CLI
> tool, written in Menard, that'll be able to run the compiler, and linker, to
> building binary files."*

He is right, and v0.5's refusal was **drawn around the wrong word.** The refusal
read: *"`exec` in particular is refused for v1: it is the largest ambient-state
hole in the list and no client needs it."* The second clause was false — there is
a client, and the client is the language's own build tool — and the first clause
was true of **one form of exec and not the other**.

### The split that should have been there from the start

| Form | The caller writes | Verdict |
|---|---|---|
| Shell string | `"cc -O2 -o out out.ll"` | **Refused, permanently** |
| **argv vector** | `["cc", "-O2", "-o", out, ir]` | **Admitted** |

**Shell strings are refused forever**, and the reasoning is not squeamishness: a
command string is unbounded ambient state in one string. The shell performs word
splitting, quoting, globbing, variable expansion, command substitution and `PATH`
lookup, and **none of it is visible in the Menard source or controllable by a
test**. A hermetic test suite cannot exist around it.

**argv-vector spawning is admitted**, and the decisive argument is not "less
dangerous" but *safer*: the argument list has **already been split by the
caller**, so there is no re-parsing step and nothing to inject, and — the part
that matters most here — the argument list is **data the compiler can see,
type-check, print and diff**. A build whose command line is a `(List Str)` can be
tested by comparing two lists. A build whose command line is a string can only be
tested by running it.

So the strongest argument against exec-ing was always an argument against the
**string** form. v0.5 applied it to both, and that was the error. This is now the
third revision in a row where an operator question exposed a **conflation** —
showable-versus-emitted in v0.5.3, representation-versus-semantics in v0.5.4, and
shell-versus-argv in v0.5.5 — and v0.5.6 made it four, with mutation-versus-purity.

### Why the client is real, and not just convenience

The tempting counter — *"a Makefile can run `clang`; the compiler only needs to
emit IR"* — is true and irrelevant, because it describes a different product:

- If the top-level build command is a shell script, then **the language's own
  integration test has been moved out of the language.** The driver exercises
  arena construction, `argv`, string handling, file I/O, `Result`, exit codes and
  process spawning in a single real program. That is a better test of the runtime
  than any corpus file, and writing it in a shell throws it away.
- The cost is small and of a kind already budgeted: ~160 lines of C, ~150 of
  TypeScript, and a closed error variant — **less than `Map`**, and the same kind
  of work (a narrow interface implemented twice), which is exactly why the §2.8
  tier rules were worth having *before* this decision was taken.
- A driver is a Menard program, so it runs on the interpreter as soon as the
  interpreter can spawn; but the gate exercises its *native* build, which needs
  stage1. So it lands at the end of phase 3, as a **second acceptance test**
  rather than a second deliverable.

### The ten rules, and where they come from

Two operations only — `spawn!` (child uses our stdio) and `spawn-capture!` (pipes
it, feeds it a `Str` on stdin). Six rules exist because **two implementations must
agree**; four exist to keep the surface from becoming a process-control library.

1. No shell, ever.
2. **No implicit `PATH` lookup.** `argv[0]` resolves as a path, so a bare name
   means `./name`. A caller wanting a search calls `(find-on-path!)` from the
   prelude, which reads `PATH` **in visible Menard code**. Same principle as
   `dump!`'s isolation: ambient influence that determines *which program runs*
   should be written down, not hidden in a primitive. It also kills a real class
   of build bug — *"which `clang` did I actually get?"* — by construction, which
   is what `mn --print-toolchain` then prints.
3. Environment inherited — a hole the **caller** owns, and distinct from rule 2:
   the environment may affect *how* a known program behaves, never *which*
   program runs.
4. cwd inherited; no `chdir!` (process-global mutation that would make every
   relative path depend on where the program had been).
5. **A NUL byte in an argument is `InvalidArgument`, never a truncation.** The
   one place in the language where a `Str` is *judged* rather than passed
   through, because `Str` is arbitrary bytes and POSIX argv is NUL-terminated.
6. **Exit statuses are not conflated.** The kernel's two outcomes stay apart,
   because a build that reads `SIGSEGV` as "exit 11" reports a crash as a status.
   The shell's `128 + n` folding is not adopted by the primitive; it lives in
   `status->exit-code`, in the prelude, where it is visible. `(exit!)` truncates
   to 8 bits, identically in the runtime and the interpreter.
7. **No `fork`. Refused permanently, and the reason is specific to this project:**
   a GC'd runtime that forks copies the heap *and the collector's and allocator's
   state* — a half-filled object, a shadow stack that no longer matches the
   machine stack, a nursery pointer into a copy-on-write region. `posix_spawn` is
   "a fresh image with a fresh heap", and since the interpreter's host cannot
   usefully fork either, this rule doubles as an agreement rule on what a child
   *is*.
8. **No signals, timeouts, `kill`, or streaming.** `Signalled` is reported and
   nothing else; the parent installs no handlers and forwards nothing; stdin is a
   whole `Str` up front. A hung child hangs the build, and that is v2's problem.
   Refusing them **as a group** is what keeps this from growing into a
   process-control library — each is plausible alone, and none serves a compiler.
9. Errors are a closed Menard variant; no `errno`, no `strerror`.
10. **`Unsupported` is the interpreter's escape hatch**, so the hermetic corpus
    claim is enforceable: spawning is *disabled by default* there.

### The asymmetry that keeps the fixed point safe

This is the part worth remembering, because it is what makes an "ambient state
hole" harmless:

> The compiler's **output** never consults a child. The driver runs the compiler;
> the compiler emits IR; IR emission is a pure function of the source. So the
> toolchain may determine whether a build **succeeds**, never what the compiler
> **emits**.

Obligations O, I, T and A (§2.11) are untouched, and §2.11.B's rule carries the
weight. Two greppable rules follow: **a child never inherits the descriptor
carrying the artifact** (`mn emit` spawns nothing), and **captured child output
is never compared** (clang's stderr contains paths and versions).

### The driver, and the second acceptance test

```
mn emit | check | build | run
```

- Intermediates go **beside the output**, never in `TMPDIR`; `(rename)` makes the
  build atomic, so an interrupted or failed build **never leaves a stale
  artifact** — which is what makes it safe to interrupt `make bootstrap`, and what
  stops a later gate run from comparing a half-written binary.
- Toolchain paths come from flags with build-time defaults. **No `PATH` lookup**
  (rule 2), so `--cc` or the recorded default decides.
- `mn run` maps the child's status to its own exit code via `status->exit-code`.

**And the driver is now inside the gate's coupled surface**: if the artifacts are
produced by the driver, then its `argv` construction, path handling and spawn
ordering are part of what must be deterministic. Hence a **new success
criterion** — the artifact `mn` produces must be byte-identical to the harness's
— which is the best end-to-end test of the runtime the project has, and one that
no IR comparison would catch.

### A pre-existing hazard this surfaced

Once a driver hands paths to `clang`, an absolute path has a **new route into the
artifact**: through the IR's `source_filename` and module identifier, which the
compiler emits. Rule now stated explicitly in §2.11.I: those derive from the
module path **as the user gave it**, never from a resolved absolute path. It is
deterministic by construction because the gate supplies the same path to stage0
and stage1 — and it is the sort of thing that breaks by calling a path-normalising
helper "for tidiness".

### The test tier this creates, and why it is fenced

**Spawning and the virtual filesystem do not compose**: a child is a real process
on the real filesystem, and the interpreter's virtual FS does not extend into it.
So rather than weaken the hermetic claim, it is made *checkable*:

- the interpreter runs with spawn **disabled**, every call returning
  `(Unsupported)`;
- a **stub child** echoes its `argv` and exits with a scripted status, so the
  driver's argument construction is asserted **exactly**;
- `tests/proc/` is the only tier that spawns for real, and it is named as
  non-hermetic rather than quietly exempted.

### Propagated

§1.1 (a build tool written in its own language), §1.2 (eight criteria), §1.3
(non-goals: shell strings, `fork`, signals, timeouts, per-spawn env/cwd, streaming
child I/O), §2.5, §2.10, §2.11.B (the spawning case as the clearest instance of
the boundary rule), §2.11.I (absolute paths), §2.15 (Tier 1½; the refusal of
shell strings and `fork` moved into Tier 2's permanent list; the driver), §3.1,
§3.4, §3.5, §3.6, §3.7, §3.8 (driver bugs are `argv` diffs), §3.9, §3.10, §4.1,
§4.2, §4.5, §5, §6, §7, §8.

**Still open at the time:** the static-literal / `None`-singleton question
(v0.5.4). Phase 0 — the TypeScript reader, AST, printer, spans and casing check —
remains the next build step.

---

<a id="d-2026-09-25-v0-5-4" name="d-2026-09-25-v0-5-4"></a>

## 2026-09-25 — v0.5.4: no `null`; the empty word is a sentinel, not a reference

**Status:** current

### The observation

> *"We don't have a null pointer in Menard. We therefore don't need a pointer
> reference to one."*

He is right about what the word **is**, and the spec was wrong to call it "null".
It is not a reference to anything, because there is no null object for it to
point at. The name invited precisely the reading he had — *this looks like a
Menard value* — so the name is gone throughout. §2.2 now says **the empty word**,
and §2.10 says plainly that there is no `null`, no operation returns one, and no
`deref` needs a null check.

### But the word survives, and the reason is not about the language

It is load-bearing for allocator hygiene, and the mechanism is unavoidable:
**a freshly allocated object is filled field by field, and filling a field may
itself allocate.** `Cons(Leaf(1), Leaf(2))` allocates the two leaves before it
has finished the cons. So the collector can run while an object has unwritten
slots.

Without a distinguished word, those slots hold whatever the memory held before: a
**stale pointer** into a freed object, or an **even non-pointer** such as a code
pointer. Either is traced, and either fails **silently and deterministically in
every native build**, while the interpreter, which has no heap, never does —
§2.14's blind spot exactly. With the empty word, the worst case is a wasted read.

### The part that is actually his point: demote it from mechanism to backstop

His instinct is right if it means *the design should not depend on it* — and it
should not. So a stronger obligation is now stated, and **asserted in
heap-verify**:

> **No published object ever contains the empty word.** Every slot is written
> before the object can be reached by the collector, by a root or by another
> reachable object.

That is an emitter and allocator obligation (evaluate fields, then allocate, then
store, with no intervening allocation), and it is checked rather than assumed.
The pairing is deliberate and worth recording as a principle:

> **Without the net, violating the discipline is corruption; with the net alone,
> violating it is invisible.**

Providing both is what makes the sentinel cost one test and buy a whole failure
mode. The collector no longer *depends* on the word; the word is what makes a
mistake cheap while the assertion is what makes a mistake loud.

### A real bug this surfaced: `mn_root_push` must initialise the slot

If the empty word is load-bearing anywhere, it is here. A root slot is
`alloca` output and holds the previous frame's dirt on entry; a collection
between the push and the emitter's first real store would trace stack garbage.
**`mn_root_push` now writes the empty word into the slot before pushing it.** One
store, and an entire class of intermittent crash disappears. This is the only
place the empty word is written deliberately, and it is why the second legitimate
occupant of the word does not survive as a live case.

### Zeroing is now justified, not asserted

`mn_alloc` zeroes the body — and (§4.2) this is why: it is what makes the empty
word work, in both directions, including **recycled** objects from the free list,
which must be scrubbed before being handed out. Bump allocation from fresh pages
needs no work; the cost is one `memset` per promoted object.

The collector's rule was also restated so it cannot be misread (§4.3, §2.2.1). It
is **not** "odd means immediate, even means pointer". It is: odd → immediate; the
empty word → nothing; even non-zero → pointer, and the *shape kind* says whether
that is a heap object, a static object, or a code pointer. The word is the third
case, not a special kind of value.

### Consequence worth keeping: `immortal` generalises

`immortal` was "interned symbol"; it is now "**statically allocated**", because a
`None` singleton and (probably) string literals belong there too. That raises a
question the spec had not asked:

> Is a `Str` **literal** a static object or a heap allocation, and is `None` a
> per-instantiation static singleton?

**Flagged as open, not decided** — and answered the next day in the static
objects entry above, in favour of yes to both, generalised to every nullary
constructor and to `Float` literals. The observation recorded here that survived
the answer: a **null-as-`None`** encoding buys nothing beyond the singleton, so
the absence of a null *value* is *available* as an `(Maybe T)` representation for
pointer-shaped `T`, and is **not needed**. Which is a nice inversion of the
operator's own point: because null is not a value, it could be a representation —
and the reason we don't bother is that the singleton is now free.

Note also that this entry's `immortal` was, in hindsight, a **location wearing a
layout's clothes** — the conflation the static-objects entry untangles by
splitting the enum into a layout kind and a location bit.

### The general lesson

> **A language can have a distinguished word in its heap representation without
> having that word in its semantics.**

Every revision had used the two interchangeably, and the naming carried the
error. §1.3 now lists `null` as a non-goal; §8 requires that the empty word
appear in no Menard type, no canonical text form and no debug output; §6 gains a
risk row for mistaking it for a language feature.

---

<a id="d-2026-09-25-v0-5-3" name="d-2026-09-25-v0-5-3"></a>

## 2026-09-25 — v0.5.3: `dump!`, and a gap the spec had been hiding

**Status:** current

### The question, and what it exposed

> *"Can a string buffer not show the string representation of the buffer? Really
> helpful for debugging."*

It can — but the more important outcome is that **the question found a hole in
the spec that had been there since v0.4.** Every revision from v0.4 onward
justified making `Ref`, `Fn` and `StringBuffer` non-showable by saying that
"debug printing is isolated" (§2.13, ADR 18's disposition), and **no such
operation was ever defined.** It was cited as the safety valve for a restriction
while not existing. Now it does: **§2.16, `dump!`**.

Worth recording as a failure mode of its own: a document can cite a mechanism as
justification for a restriction, repeatedly and in good faith, without that
mechanism ever being written down. The citation is the thing that stops anyone
checking.

### Answered directly, first: the contents are already visible

Three routes existed even then, none needing a language change:

- `write!(1, Buf.to-str!(sb))` — contents, byte-exact, stdout;
- `show(Buf.to-str!(sb))` — quoted form, for a message;
- `Buf.length` / `String.byte` — raw inspection.

So the *need* was already met. What was missing was a printer for the cases where
the type system deliberately refuses.

### Re-argued, and the argument is stronger than the one in the spec

Why `show` must refuse `Ref` and `StringBuffer` — and this is a better argument
than the "mutable, hence run-dependent" line that was then in §2.12:

**For both types, the value *is* the identity; the contents are other values.**
Therefore:

- A contents-based `show` would not be a function of the value: two distinct
  buffers holding identical bytes are distinct values that would print
  identically, breaking §2.13's requirement that the text be **injective over a
  value's bits**.
- Any contents-based order would be **inconsistent with the equality** §2.12
  defines for them (identity) — so they cannot be orderable either, and this
  falls out of the same fact rather than being a second decision.
- And the practical one: **showability composes.** A showable buffer makes every
  record, list and map containing one showable, so a buffer's *current contents*
  could reach an emitted byte several files from the mistake. Crossing that
  boundary explicitly is a deliberate, greppable act (`Buf.take-str!`, and since
  v0.5.6 `Buf.to-str` unmarked); `show` would be silent.

Note what this does *not* claim: it is not that a showable buffer would
necessarily break determinism — a deterministic program has deterministic buffer
contents. It is that `show` would stop being a function of a value, and that the
identity discipline would leak by composition. Those are the real objections.

### The design: isolation by type, not by convention

```
let dump![a](v: a) -> Unit    ; loose structural text to fd 2
```

**The isolation rule, and it is the whole design:**

> `dump!` writes only to fd 2. Debug text **has no way to become a value.**

No `Debug` type, no accessor, one consumer — the fd-2 writer. So debug text
cannot reach an emitted byte by accident, through a container, through a `show`,
or through an alias.

**The payoff is the property you actually want:** a **forgotten `dump!` cannot
break the fixed point.** No cleanup pass before a bootstrap run, no discipline
required, and a debug call left in a hot path costs one write to fd 2. That is
why it is safe to sprinkle, and it is the reason the isolation is structural
rather than a convention — the `!` convention (then ADR 30) is unchecked by
design and could not have carried this.

**Consequence, unusual enough to state:** `dump!` output is the only thing in the
system permitted to be **non-reproducible**. It may contain addresses and may
differ between the interpreter and a native build — permitted *because* it
cannot be an emitted byte.

**Rejected alongside:** a two-step design with a built-in nominal `Debug` type
(buys composability, loses the guarantee the moment anyone adds an accessor —
recorded as the v2 path, to be taken deliberately or not at all), and
`--no-debug` elision (eliding a call skips **evaluating its argument**, which may
have effects — the effect-system question §1.3 excludes). §1.3 now lists "debug
text as a value" as a non-goal.

### Loose policy, one engine

`dump!` is the same traversal as `show` with a different policy — one memoisation
table, one termination argument, so the two cannot drift where they overlap. It
extends `show` as follows: `Ref` → contents (never the address); `StringBuffer` →
contents plus byte length; `Fn` → symbol-or-address **plus the environment**.
That last one is deliberate: closure capture (§2.6) is a predictable thing to
need to debug in this project, and the environment is what goes wrong.

### A silent assumption made explicit

`show`'s termination argument **depends on immutability** — immutable structures
cannot be cyclic, so structural traversal terminates by construction. `Ref`
breaks exactly that. So `dump!` needs a fixed depth cap (16) and prints `...`,
rather than a visited set (no per-call state, cannot itself diverge, trivially
identical in both hosts).

Worth recording for its generality: any future change that makes cycles
constructible in a *showable* type would move `show` outside the fixed point and
make the gate fail intermittently. That is one more reason the reference-type
list is closed (§2.3) — and it is why static objects, which are immutable and
fully written at compile time, cannot reintroduce the problem.

### Two kinds of text on stderr, with opposite rules

The new trap, stated because it is silent:

| | Compiler diagnostics | `dump!` output |
|---|---|---|
| Deterministic? | **yes — required** (§3.7 byte-compares messages) | **no** — may contain addresses |
| Compares in tests? | yes | **never** |

So: never call `dump!` from a diagnostic path, and never byte-compare its output
(capture fd 2 and assert structurally). Three mechanisms, three contracts: `show`
is the canonical text *in* the artifact, diagnostics are deterministic human text
*beneath* it, `dump!` is non-reproducible text that must never be either.

### Honest amendment: the intrinsic count

v0.5.2 said the compiler-known set was "**exactly four**". That was wrong. The
*criterion* was right — "needs per-type synthesis" — and it produced the wrong
count, because §2.16's debug printer needs exactly that machinery. **It is five**
(§2.8.1). The correction is recorded rather than quietly fixed, because a count
stated emphatically is what future additions get justified against.

### Naming corrected in the same pass

v0.5.2 listed the stdout printer as `print` in §2.8.1 and as `print!` in the
§2.15 seam — a straight inconsistency. The seam spelling won at the time; v0.5.6
removed the suffix from both, so the inconsistency is now moot.

**`dump!` rather than `print-debug!`**, on greppability: you want to find every
debug call in a codebase, and `dump` cannot be confused with `print` or `write`
in a grep. v0.5.6 kept the name and dropped the suffix, which strengthens the
point rather than weakening it. The static-objects entry adds one constraint:
`dump` must not report static-ness, because no operation may notice it.

### Propagated

§2.11.I rescoped to **emitted bytes** (narrower than "everything ever written"),
with §2.16 as the named exception; §2.3, §2.7, §2.12, §2.13, §3.6, §3.7, §3.8,
§4.5, §5, §6, §7, §8 all updated. §4.5 gains **flush stderr before `panic`** —
the practical half of the debug story, and the difference between having the last
debug line before a crash and not.

---

<a id="d-2026-09-25-v0-5-2" name="d-2026-09-25-v0-5-2"></a>

## 2026-09-25 — v0.5.2: `StringBuffer` is built in, and a mispricing corrected

**Status:** current

### Ratified by the operator

Three in one line, and the first two were already written in v0.5.1 as
recommendations, so this confirms rather than changes them:

1. **`Map` instances are immutable** — value semantics, structurally shared.
2. **`Map` keys must be orderable.**
3. **Equality must exist across all instances.** `Equatable` is a total
   predicate, not a subset of the other two: `Ref`, `StringBuffer` and `Fn` are
   equatable by identity even though none of them is orderable or showable.

### Ratified by the operator, over my recommendation: `StringBuffer` is a built-in

The operator's stated reason was that `toString` would then be efficient. He
pushed back after I recommended prelude implementation, and he was right to —
because **my reasoning was wrong, in a way I had written into the spec.**

**The correction.** I had priced a built-in buffer at the cost of **opaque extern
types** — the abstract-type feature deferred in §2.7. That price is only correct
for an `extern`-backed type whose C layout the typer cannot see. A **built-in
nominal type** — exactly the treatment `Map` receives — needs **no new language
feature at all**. The real cost is a few hundred lines implemented twice.

**The consistency argument that settles it.** `Map` was admitted to the
runtime-backed tier *precisely because it needs in-place mutation*. A string
buffer needs in-place mutation too. Refusing one while accepting the other makes
the tier rule arbitrary. So the tier rule's second clause is now stated
explicitly: an operation belongs in §2.8.2 when it needs in-place mutation **and
the compiler itself is a client that needs it on a hot path**. A criterion with a
named client, not an open door.

**What the built-in actually buys:** `Buf.take-str!` is `O(1)` (shared payload
shape → pointer move, saving the largest allocation the compiler makes);
`Buf.to-str!` is `O(1)` on repeat (cached); and append allocates no cons cell (the
dominant cost under a bump-allocating nursery).

**And the honest floor**, recorded so the built-in is not mistaken for necessity:
a chunk list is linear time and would pass the gate, and a compiler can stream
chunks to stdout with `write!` and need no buffer at all. The built-in buys
constants and one avoided copy, not asymptotic safety.

### The design that came out of the exchange

My first instinct — a consuming `sb-finish` — was worse, and the operator's
prompt produced a better shape. Consuming means **use-after-finish**, an affine
discipline the language has no machinery for. Instead:

```
Buf.to-str!(...)   ; non-destructive, cached      → Buf.to-str   since v0.5.6
Buf.take-str!()    ; transfers storage; buffer becomes empty
```

`Buf.take-str!` transfers and leaves the buffer **empty and valid** — no hazard,
total function, and the `!` is honest because it does mutate.

**And this pair is what eventually broke the `!` rule.** Three revisions argued
about `Buf.to-str!` versus `Buf.take-str!` while both carried a `!` that
distinguished nothing. v0.5.6's rule is the resolution: the non-destructive one
loses the marker, and the pair now reads the way it always should have.

The static-objects entry adds one clause to this pair: **the backing store is
always heap-owned**. Sharing with a `Str` is what copy-on-write is for; adopting a
*static* payload would mean writing to `.rodata`.

### ADR 34: copy-on-write after a non-destructive `Buf.to-str!`

Because a `Str` handed out by `Buf.to-str!` **shares** the backing store, the
buffer's next append must **copy before writing in place**; otherwise an append
mutates an immutable `Str` a caller already holds. A **semantic** rule, not an
implementation detail, because it is implemented twice.

The **TypeScript hazard runs the other way**: in C, sharing a payload is a
deliberate act; in TS a `Uint8Array` handed to a `Str` is not copied by default,
so sharing is the *natural* thing to write. The interpreter's author would get
this wrong by doing the obvious thing, and if the C runtime made the same mistake
the gate could pass. Flagged explicitly in §3.9 as the one built-in with a host-specific
trap.

### Rejected: a general `MutBytes`

Considered and rejected as the alternative primitive: a mutable byte array
built-in, with `StringBuffer`, growth and `to-str` all in the prelude on top.
Smaller and more general, and it would unlock efficient growable arrays — but it
opens a **general mutation door** rather than one purpose-built cell whose
predicates are non-showable and non-orderable **by construction**. Recorded as
the v2 option; §1.3 now lists general mutable arrays as a non-goal.

### Propagated

Shape kind **`string` renamed `bytes`** (§2.2.1); **ADR 5 amended** to exactly two
enumerated reference types; §2.11.I's identity list extended; §2.13 gains a "no
spelling" row; §4.2/§4.4 gain `mn_realloc`; §6 gains two risk rows; §7, §8
propagated. The static-objects entry later widened `bytes` further, to carry a
`Float`'s f64 as well — which is the same shape doing the same job a third time.

A **third mispricing** joins the record from v0.3 and v0.4, with the same lesson:
**the cost is in the typechecker and the runtime, not the backend.**

---

<a id="d-2026-09-25-v0-5-1" name="d-2026-09-25-v0-5-1"></a>

## 2026-09-25 — v0.5.1: the surface, the seam, and the collector's shape kinds

**Status:** current

### Ratified by instruction: the intrinsics go in the spec (§2.8)

Asked directly, and agreed. But the useful move turned out not to be a *list* —
it was a **placement rule**, which answers "what are the intrinsics" and "where
does a string buffer live" as one question:

| Tier | Rule | Implemented | Spec'd? |
|---|---|---|---|
| Compiler-known | needs **per-type synthesis** | twice | yes |
| Runtime-backed | needs mutation or an opaque C representation | twice | yes |
| Prelude | expressible in Menard | **once** | listed only |
| Host seam (§2.15) | touches the OS | twice | yes |

Governing principle: **whatever is implemented twice belongs in the spec.**

**The result is that the compiler-known set collapsed to four operations** —
`show`, `print`, `=`, `compare` — because they are exactly the ones the derive
engine must synthesize. (v0.5.3 corrected the count to five.)

### The `!` convention: convention, not effect system (ADR 30)

Enforcement would be **propagation**, and propagation is an effect system — which
§1.3 excludes. It dies on higher-order code: *what is `map`'s effect when its
argument performs I/O?* So: a convention with a defined meaning, appearing in no
type, propagating nowhere, enforced by a linter.

**v0.5.6 rewrote this ADR.** The convention survives, but narrowed to observable
mutation — and the "names the §2.11.B boundary" justification, which was the
whole reason it was extended to I/O in the first place, is withdrawn: the
boundary is now marked by the confinement of `extern`.

**Mechanical catch from the same revision.** `extern mn_sb_append!(…)` cannot
work: in `extern` **the name *is* the C symbol**, and `!` is illegal in C
identifiers. Externs keep C-legal names; any `!` lives on the Menard wrapper —
needed anyway for `Result` mapping and `EINTR` retry.

### The collector was wrong in v0.5, in two places (§2.2.1, ADR 9/24)

v0.5 asserted "odd means immediate, even means pointer" as the collector's
decision rule. **That is false**, because two kinds of even word can sit in a heap
slot without being heap pointers: a closure's **code pointer** (§2.6), and an
interned **symbol** (§2.2). Neither can be fixed by a field map, which type
parameters made impossible. The fix is a **shape kind** — `ordinary`, `closure`,
`bytes`, `immortal` — a fixed property of a built-in shape, not of a type
argument, so the no-monomorphization argument survives.

Recorded as a general lesson: **the tag bit is necessary but not sufficient.**
(v0.5.4 came back to the same sentence a third time, and restated the rule so the
empty word is the third case rather than a special kind of pointer. The
static-objects entry came back a fourth, with the f64 payload.)

### Bytes, chars, and the seam

**No `Byte` type; `Char` is a scalar value; `Str` is arbitrary bytes** (§2.3,
ADR 32). `Char` as v0.5 defined it cannot be a byte, and a `Byte` type is a
second integer type, which ADR 3 rejects for `Int32` on three grounds that
transfer exactly. Note where the cost lands: representation-free,
surface-expensive.

**The host seam (§2.15), and §2.11.B.** Tier 0 floor (argv, read/write file,
stdout/stderr, exit), Tier 1 utility, Tier 2 v2. `IoError` is a closed Menard
variant with codes and **never `strerror`**. Six rules, of which the first is a
genuine v0.5 defect: **`print` shows, `write` emits** — `print` derives through
`show`, which quotes a `Str`, so the emitter could not have written IR through
it. (Spelt `print!`/`write!` at the time.)

**§2.11.B (Boundary)**: ambient state may *enter* a program but may never *reach*
emitted bytes except through an argument the fixed point also supplies.

**A new cost centre, named**: §2.8.2 and §2.15 are implemented **twice** — C
runtime and interpreter must agree exactly.

---

<a id="d-2026-09-25-v0-5" name="d-2026-09-25-v0-5"></a>

## 2026-09-25 — v0.5 ratified

**Status:** current

### Ratified: type parameters on user nominal types (§2.3, ADR 23)

```
record Pair[a, b] { fst: a, snd: b }
type Tree[a] =
  | Leaf(a)
  | Node(Tree a, Tree a)
  | Empty
```

**The catch, and why it decided the collector.** Polymorphic bodies compile once
only if the code knows nothing about its type arguments — but the shape
descriptor carried a GC field map, and that depends on the instantiation.

| Option | Cost | Verdict |
|---|---|---|
| Monomorphize per instantiation | ~400 lines, duplication, compile-time growth | **Rejected** |
| Pass type dictionaries as hidden arguments | An ABI change reaching into closures | **Rejected** |
| **Decide pointer-vs-immediate by tag bit at collection time** | Invariants become load-bearing | **Accepted** |

**Consequences accepted:** §2.2's invariants cease to be conventional; "no
unboxed fields" and "no general mutable arrays" move from preference to non-goal;
the allocator must zero bodies and the collector skip the empty word. **v0.5.1
then found that tagging alone is insufficient** and added shape kinds — and the
static-objects entry split those into a layout kind and a location bit.

**The fences:** declared never inferred; types not type constructors; no type
classes; no subtyping or row polymorphism; aliases nullary.

### Ratified: no Hindley–Milner inference (§2.3, ADR 21)

All representation work is genuinely free, but two moving parts disqualify it:
the **value restriction** (`Ref` + let-generalization is unsound, so
`let r = ref([])` would generalise to `∀a. Ref (List a)`), and
**diagnostics** (unification failures reported far from the cause). Explicit
parameters are **additive** with later inference, which decides it.

### Ratified: aliases, and two views of every type (§2.3, ADR 25)

Operator's argument, correcting an error in the previous entry: alias names
should be retained for error messages, because flattening them makes diagnostics
"very very detailed". Accepted, reversing the earlier claim that aliases need no
export. Canonical view (expanded, everything emitted) versus display view (alias
names, diagnostics only). Diagnostics remain outside the fixed point but must
still be deterministic, because §3.7 byte-compares messages. A `pub alias` is the
module's **vocabulary**.

### Ratified: casing is enforced (§2.1, ADR 26)

Upper for types and constructors; lower for values, functions, fields and type
variables. Checked in parser and typer, not the lexer — `Foo` could be either,
and only the surrounding form knows.

### Ratified: private by default, `pub` to export (§2.7, ADR 27)

Rejected automatic export of every declaration. **Derived functions are always
internal and always linkable**; a `pub` signature may not mention a private
nominal type. (`extern` was added to the non-exportable list in v0.5.1, and
confined to the seam modules in v0.5.6 — which is what gives ADR 27's second
half something to enforce.)

### Node: "union types" clarified

The operator meant **variant types**, not untagged structural unions. Variants
already exist; structural unions remain out (§1.3).

---

<a id="d-2026-09-25-v0-4" name="d-2026-09-25-v0-4"></a>

## 2026-09-25 — name check closed; v0.4 written

**Status:** current

### Name check: **closed, clean**

Verified by the operator (Graeme, 2026-09-25). The sources searched were not
itemised in the report, so the checklist below stands as the list of places the
name would matter, not as a per-source audit trail.

- esolangs.org wiki
- Wikipedia's list of programming languages, and TIOBE
- Rosetta Code language index
- a plain web search for `"Menard" programming language`
- crates.io, npm, PyPI — matters only if host tooling is ever published

The presentation rule stands: always introduce the name with Borges attached,
because "Menard" alone is a French surname, a county in Illinois (named for
Pierre Menard, its first lieutenant governor), a town in Texas, and one letter
from a US hardware chain.

### v0.4: renamed, and the adversarial review incorporated

| # | Finding | Disposition |
|---|---|---|
| 1 | The gate proves *determinism*, not *correctness*; §2.11 covered one of four obligations | **Accepted, structural.** §2.11 (four obligations) and §2.14 added. |
| 2 | Address-bearing values can reach emission; "not orderable" ≠ "not showable" | **Accepted.** §2.12: separate positive predicates. |
| 3 | `Sym` ordering unspecified | **Accepted.** Byte-wise on the *name*, never the address. |
| 4 | Equality/order *consistency* under normalisation | **Accepted; my own concern withdrawn** — for well-formed UTF-8, byte order *is* code-point order. |
| 5 | Orderable is *recursive*; nested map keys need a content-derived order | **Accepted.** §2.12 recursive; §2.11.O: ordered by sorted entries. |
| 6 | Tagged multiply needs wide intermediates | **Accepted in substance, rejected in mechanism.** `Int` is `Z/2^63`, so only the product *mod 2^63* is needed, which fits in 64 bits. ADR 19, with the warning that a naive tagged multiply is wrong *and deterministic*, hence invisible to the gate. |
| 7 | `asIntN(63, …)` applies to *untagged* values only | **Accepted.** §2.2, §3.9.2. |
| 8 | "No perf argument for `Int32`" is true of the backend, false of the TS host | **Accepted.** Iteration-speed cost, not correctness. |
| 9 | 63-bit leakage into spans/lengths: non-issues | **Accepted as knocked down.** Seeds fixed to constants anyway. |
| 10 | Instantiating polymorphic built-ins implies real monomorphization machinery | **Accepted at the time — superseded in v0.5.** The derive-engine half stands. |
| 11 | "Paid once" is backwards | **Accepted.** §2.9 rewritten as a trade paid per idiom. |
| 12 | "Small enough for one person" understates total work | **Accepted.** §7 revised; hidden cost named as two behaviourally identical executions of the language — the interpreter, and the backend with its runtime. |

**Vera's verdict on §2.11 vs. call-site predicates** — she confirms the design:
predicates relocate the discipline rather than removing it. §2.14 carries that
argument.

### Ratified: the language is called **Menard**; source files use `.mnd`

After Borges' *Pierre Menard, Author of the Quixote*, in which an author writes a
text word-for-word identical to Cervantes' — not a copy, but the same words
arrived at from an entirely different world. The project's compiler is one text
executed in two different worlds — interpreted by a TypeScript oracle, and run as
native code built from its own output — and the two must arrive at the same
bytes. The name leads on the **identical text** half of the design rather than
the **self** half: the self is already carried by the bootstrap chain, and the
comparison is the stranger claim.

**Extension: `.mnd`** — the consonant skeleton, matching the three-letter
convention. Rejected `.men`, which reads as an ordinary English word.

**Rejected alternatives** (recorded so the reasoning is not re-litigated):

| Name | Source | Why not |
|---|---|---|
| Quine | W.V.O. Quine; a quine is self-reproducing | Exact, but Quine gave us *quasi-quotation*, a self-referential mechanism — and this language bans macros. Naming it after the man who contributed the thing it forbids is a hostage to fortune. |
| Raspe | Baron Munchausen, who bootstrapped himself out of a swamp | Ties to `make bootstrap`, but nobody would guess it. *Munchausen* itself rejected for the syndrome collision. |
| Ouroboros | The snake eating its tail; Eddison's *The Worm Ouroboros* | The right image, but not a person, and long to type. Better as a diagram. |
| Neumann | von Neumann — self-reproducing automata | The deepest theoretical fit, and the least distinctive name. |

### Ratified: `Int` stays 63-bit; one integer type (§2.2, ADR 3)

- **Rejected 32-bit `Int`:** not faster — in the tagged representation `add` is
  one instruction at any width.
- **Rejected `Int32` + `Int64`:** conversion noise, duplicated arithmetic paths,
  and a *second axis* on which the interpreter and the backend can disagree.
- **Standing escape hatch:** if 63 bits ever proves wrong, make `Int` 32-bit
  outright, not add a second type.
- **v0.5.1 note:** this argument is what refuses a `Byte` type, and the tag bit
  turned out to need shape kinds beside it.
- **Static-objects note:** ADR 4's "boxed `Float`" turned out to need the `bytes`
  layout, for the same reason — the representation table is a place where each
  entry must say what the collector should *not* look at.

### Ratified: no macros, ever (§2.9, ADR 7)

Permanent, not deferred. The special-form list in §2.5 is the whole language.

### Ratified: determinism derives from the type, not the container (§2.11, ADRs 8, 16)

No caller-supplied ordering predicate in output paths. Consequence: `Map` is free
to be any implementation internally — and in v0.5.1 that freedom deleted the hash
function from the agreement surface entirely.

### Ratified: one compiler, bootstrapped by a TypeScript interpreter (§3.5, §3.9, ADRs 13, 15)

There is one compiler, written in Menard. The reference interpreter — TypeScript
on Bun — is both the oracle and the bootstrap host: it runs the compiler as
stage0, stage0 compiles the compiler to stage1, and the gate is that the two
emit identical IR for the compiler's own source (`ir0 == ir1`). No compiler
binary is ever committed; every bootstrap starts from source.

Host integers model **63-bit** wrapping (`BigInt.asIntN(63, …)`), not 64-bit, and
model `Int` **untagged** — the tag is backend-only.

---

## Resolved by the v0.4 review

The five candidate holes raised from re-reading v0.3, kept for provenance:

1. `Sym` ordering → fixed: byte-wise on the name (§2.12).
2. `Str` ordering → my framing was wrong; the real issue is equality/order
   consistency, fixed by banning normalisation (§2.3).
3. Orderable defined only by exclusion → fixed: the predicates are positive and
   recursive (§2.12).
4. "Output the fixed point depends on" was an unenforceable convention → fixed:
   showability is a type-level check, and debug printing is isolated (§2.12,
   and properly defined in §2.16 as of v0.5.3).
5. Polymorphic built-ins in a generics-free language → the premise no longer
   applies (§2.8).
