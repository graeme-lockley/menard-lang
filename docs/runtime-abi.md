# Runtime ABI (`mn_*`)

Map: [docs/architecture.md](architecture.md#runtime-invariants-stated-here-once).

**Status:** informal inventory for Build A — enrich as the seam grows.  
**Contracts:** Runtime ABI ≠ Platform API; Runtime ABI ≠ foreign C FFI ABI.
See [design-libraries-concurrency.md](design/libraries-concurrency.md) §2.2 and
[decisions.md](decisions.md) (purpose + library philosophy; Build B FFI).

Apps and ordinary `stdlib/` modules never call `mn_*` directly. Seam modules
declare private `extern mn_*` and publish `pub let` wrappers. `extern` is never
`pub`.

**Foreign FFI** (Build B) uses a separate conversion layer: modules under a
`/ffi/` path may declare non-`mn_*` `extern` symbols; those must not be added
to this catalogue. Example: [examples/ffi/sqlite/](../examples/ffi/sqlite/)
(`sql_*` → libsqlite3). Conversions touch tagged words only in the bridge
(e.g. `sql_ffi.c`), not in Menard source.

## Seam modules (may declare `extern`)

| Module | Role |
|---|---|
| `stdlib/sys.mnd` | Process argv, env, exit |
| `stdlib/io.mnd` | Std streams constants; read/write files and fds |
| `stdlib/fs.mnd` | Filesystem predicates and path OS ops |
| `stdlib/proc.mnd` | Argv-vector spawn |
| `stdlib/time.mnd` | Wall clock only (`mn_now_ms`) |
| `stdlib/sched.mnd` | **Internal** task runtime (Build D) — not Platform API; prefer `std/task` |
| `stdlib/net.mnd` | Parkable TCP/UDP + OpenSSL TLS (Build F); interpreter `Err(Unsupported)` |

Confinement is enforced by the host module loader (`E_EXTERN_SEAM`) and by lint
tests. Compiler/runtime-internal symbols (strings, maps, GC, apply, floats, …)
live in [`runtime/include/menard.h`](../runtime/include/menard.h) and are linked
from [`src/emit/bc-writer.mnd`](../src/emit/bc-writer.mnd); they are not this
Platform seam catalogue.

### Internal task runtime (Build D — not Platform API)

See [build-d-tasks.md](design/builds/d-tasks.md) and [build-c-suspension.md](design/builds/c-suspension.md).
Public façade: `stdlib/task.mnd` (no `extern`; wraps `std/sched`).

| Symbol | Seam wrapper (`std/sched`) | Notes |
|---|---|---|
| `mn_task_spawn` | `Sched.spawn` | Thunk closure; returns task id |
| `mn_task_self` | `Sched.self` | Current task id |
| `mn_task_suspend_for_test` | `Sched.suspend-for-test` | Synthetic park (harness) |
| `mn_task_resume` | `Sched.resume` | Internal enqueue — not public wake |
| `mn_task_join` | `Sched.join` | → `Result a Unit` (`Err` = cancelled) |
| `mn_task_join_timeout` | `Sched.join-timeout` | → `Result (Result a Unit) Unit`; outer `Err` = timed out (task still running) |
| `mn_task_cancel` | `Sched.cancel` | Cooperative cancel |
| `mn_task_yield` | `Sched.yield` | Cooperative yield |
| `mn_task_wait_new` | `Sched.wait-new` | Wait-cell id |
| `mn_task_wait` | `Sched.wait` | → `Result Unit Unit` (`Err` = cancelled soft-resume); multi-waiter FIFO |
| `mn_task_wait_until` | `Sched.wait-until` | → `Result Unit Int`; `Err(0)` = cancel, `Err(1)` = timeout; deadline is mono ms |
| `mn_task_sleep_ms` | `Sched.sleep-ms` | → `Result Unit Unit` (`Err` = cancelled) |
| `mn_mono_ms` | `Sched.mono-ms` | Monotonic clock (`CLOCK_MONOTONIC`); host virtual clock |
| `mn_task_notify` | `Sched.notify` | Wake ≤1 waiter; sticky if none |
| `mn_task_notify_all` | `Sched.notify-all` | Mark cell closed; wake every waiter; late `wait` returns without parking |
| `mn_task_release` | `Sched.release` | Spend a task handle; terminal tasks retire once active joiners drain |
| `mn_task_status` | `Sched.status` | Stable status code `0` runnable, `1` running, `2` suspended, `3` done, `4` cancelled; `-1` unknown/retired |
| `mn_task_cell_release` | `Sched.release-cell` | Release an owned wait cell; late waits on a released cell fail |
| `mn_task_count` | `Sched.count-*` | Live scheduler counters: `0` records, `1` execution resources, `2` wait cells, `3` active timers |
| `mn_task_dict_set` | `Sched.dict-set` | Type-erased process dict (Build E registry) |
| `mn_task_dict_get` | `Sched.dict-get` | → `Maybe a` (honor-system typing) |
| `mn_task_defer_enter` | `Sched.defer-enter` | Defer scope enter (Build F) |
| `mn_task_defer_push` | `Sched.defer-push` | Push zero-arg cleanup closure |
| `mn_task_defer_leave` | `Sched.defer-leave` | Run LIFO cleanups for current depth |

**Timer heap capacity (CONC-16).** Scheduler deadlines are process-wide (any
`sleep-ms` / `join-timeout` / socket or TLS timeout waiter, not HTTP-only) and
live in a heap-allocated `MnTimer` array in `runtime/src/task.c`. When
`timer_arm` finds the table full, `timer_reserve` doubles capacity through
`realloc` before inserting; the existing heap remove/fire/delay operations use
the same dynamic array. There is no fixed 256-entry cap and ordinary capacity
growth never panics. A failed `realloc` remains a hard OOM
`mn_panic("mn_task: timer table full")` because there is no recovery path
without a timer slot. The host interpreter (`host/src/interp/task.ts`) already
grows its timer list dynamically, so both hosts agree past 256 concurrent
timers (`tests/task/timers.mnd`).

The separate net waiter table in `runtime/src/net.c` is still fixed at
`MAX_NET_WAITERS 256`; exhausting it returns typed `IoError.Other(ENOMEM)`, not
a panic.

### Float runtime (LIB-01 — internal, not Platform API)

`stdlib/float.mnd` is runtime-bearing but not a seam module: it declares no
`extern` and never calls `mn_*` directly. The compiler maps its nine runtime
operations to these internal C symbols (mirrored by host builtins in
`host/src/interp/float-ops.ts`). The LANG-02 formatter `mn_format_float`
(`runtime/src/float_text.c`) is shared with `show`; there is no second
formatter.

| Symbol | Runtime operation | Notes |
|---|---|---|
| `mn_float_parse` | `parse-decimal` | Strict decimal conversion after pure Menard lexeme validation; C `strtod` / JS `Number` |
| `mn_float_is_nan` | `is-nan` | NaN predicate |
| `mn_float_is_infinite` | `is-infinite` | Either infinity |
| `mn_float_to_int_trunc` | `to-int-trunc` | Safe truncating cast after Menard range/special checks |
| `mn_float_sqrt` | `sqrt` | Boxing canonicalises NaN; preserves `-0.0` |
| `mn_float_floor` | `floor` | Preserves `-0.0` |
| `mn_float_ceil` | `ceil` | Preserves `-0.0` |
| `mn_float_round` | `round` | Half away from zero |
| `mn_float_trunc` | `trunc` | Preserves `-0.0` |

### Unicode and Char runtime (LIB-03 — internal, not Platform API)

`stdlib/char.mnd` is runtime-bearing but not a seam module: it declares no
`extern` and never calls `mn_*` directly. `Char.to-code` and `Char.from-code`
are compiler-known runtime operations mapped to these two C symbols in
`runtime/src/char_text.c` (mirrored by host builtins in
`host/src/interp/eval.ts`). They are emitted as extern slots 155 and 156 after
the static strings (`extern-char-code-abs = num-strings + 155`,
`extern-char-from-code-abs = num-strings + 156`).

| Symbol | Runtime operation | Notes |
|---|---|---|
| `mn_char_code` | `to-code` | Returns the Unicode scalar value `0`–`0x10FFFF` as a tagged `Int` |
| `mn_char_from_code` | `from-code` | Returns `Some(Char)` for a valid scalar, or `None` for negative, surrogate (`0xD800`–`0xDFFF`), or above `U+10FFFF` |

The Unicode text codecs in `stdlib/string.mnd` (`chars`, `chars-replacing`,
`char-count`, `from-chars`) are pure Menard over `String.byte`,
`StringBuffer`, and `Char.to-code`/`Char.from-code`; they add no `mn_*`
symbols. `Utf8Error`, strict offsets, and WHATWG maximal-subpart replacement
are specified in `docs/menard-spec.md` §2.3.

#### Task and wait-cell lifetime (CONC-15)

A terminal task record remains joinable until its handle is spent
(`mn_task_release`) or a scope prunes it (`Task.prune`); `mn_task_status`
returns `-1` once retired. Task completion is non-consuming and wakes every
joiner. Reclamation happens at a safe point; the release points in
`runtime/src/task.c` are:

- `release_exec` — frees the fiber stack, shadow stack, closure and defers
  after the fiber has swapped back or a never-started task is cancelled.
- `maybe_retire_task` — removes a released, terminal record with no active
  joiners from the scheduler's global list, releases its done cell and returns
  it to the pool only when `exec_released` is set.
- `cell_release_internal` / `maybe_free_cell` — a wait cell is freed only when
  it is released and its `waiters`, `timers`, `io_refs` and `wait_refs` are all
  zero.

Task and wait-cell ids are monotonic and never reused, so stale handles stay
harmless. Wait cells are owned by `mn_task_wait_new`, closed by
`mn_task_notify_all`, and released by `mn_task_cell_release`, sleep cancel/wake,
net/TLS parking, mailbox close or supervisor unwind. `mn_task_count(2)` counts
live wait cells; `mn_task_count(0/1/2/3)` reports task records, execution
resources, wait cells and active timers respectively. The interpreter
(`host/src/interp/task.ts`) mirrors these release points as `releaseExec`,
`maybeRetireTask`, `cellReleaseInternal` and `maybeFreeCell`.

### Network + TLS (Build F)

See [build-f-network.md](design/builds/f-network.md). Platform façade: `stdlib/net.mnd`.
Native only — interpreter stubs return `Err(Unsupported)` for `Result` ops;
Unit closes are no-ops. The hermetic oracle excludes `tests/net` and
`tests/http` (see `ORACLE_EXCLUSIONS` in `tests/corpus/oracle.test.ts`).

| Symbol | Notes |
|---|---|
| `mn_tcp_listen` | Non-blocking listen; park via wait cells + `mn_net_poll` |
| `mn_tcp_listen_host` | `getaddrinfo` IPv4 + exact-address bind (rejects wildcard); paired with `Net.listen-host` |
| `mn_tcp_accept` / `mn_tcp_connect` / `mn_tcp_read` / `mn_tcp_write` / `mn_tcp_close` | Non-blocking; park via wait cells + `mn_net_poll` |
| `mn_tcp_local_port` | `getsockname` → bound port (`Result Int IoError`); enables `listen(0)` |
| `mn_tcp_accept_timeout` / `mn_tcp_connect_timeout` / `mn_tcp_read_timeout` / `mn_tcp_write_timeout` | Relative ms; `Err(Timeout)` leaves the fd open (except connect, which closes) |
| `mn_udp_bind` / `mn_udp_send` / `mn_udp_recv` / `mn_udp_close` | Same parking model |
| `mn_tls_client` / `mn_tls_client_timeout` | Verified client: trust store, hostname, SNI; parks via `mn_park_fd` |
| `mn_tls_client_insecure` / `mn_tls_client_insecure_timeout` | Development-only; skips verify; still sends SNI |
| `mn_tls_server` / `mn_tls_server_timeout` | OpenSSL over an existing TCP fd |
| `mn_tls_read` / `mn_tls_write` / `mn_tls_close` | TLS I/O over a handshake id |
| `mn_tls_read_timeout` / `mn_tls_write_timeout` | Relative-ms TLS read / write |

## App-facing seam symbols

### `std/sys`

| Symbol | Platform wrapper | Notes |
|---|---|---|
| `mn_exit` | `Sys.exit` | Exit code truncated to 8 bits by the runtime |
| `mn_arg_count` | `Sys.arg-count` | After `mn_init`; no program name |
| `mn_arg` | `Sys.arg` | Panics if out of range |
| `mn_getenv` | `Sys.getenv` | `Maybe Str` |

### `std/io`

| Symbol | Platform wrapper | Notes |
|---|---|---|
| `mn_write` | `Io.write` | `Result Unit IoError` |
| `mn_read_file` | `Io.read-file` | `Result Str IoError` |
| `mn_read_line` | `Io.read-line` | `Result Str IoError`; reads one line byte by byte on `fd`, keeps the trailing `\n`, returns `Ok("")` at EOF, caps at 1 MiB (`TooLarge`) |
| `mn_write_file` | `Io.write-file` | `Result Unit IoError` |

`IoError`: `NotFound`, `Permission`, `Exists`, `IsADirectory`, `NotADirectory`,
`InvalidPath`, `TooLarge`, `Other(Int)`, `Timeout` (28), `TlsVerifyFailed` (29),
`Unsupported` (36; shared with `SpawnError.Unsupported`), `TlsHandshakeFailed` (37).

### `std/fs`

| Symbol | Platform wrapper | Notes |
|---|---|---|
| `mn_exists` | `Fs.exists` | |
| `mn_rename` | `Fs.rename` | `Result Unit IoError` |
| `mn_isatty` | `Fs.isatty` | |
| `mn_mtime` | `Fs.mtime` | Epoch ms, or `0` if missing |
| `mn_cwd` | `Fs.cwd` | |
| `mn_ensure_dir` | `Fs.ensure-dir` | `mkdir -p` |
| `mn_list_dir` | `Fs.list-dir` | `Result Str IoError`; newline-separated names (`Fs.list-dir` splits and sorts) |
| `mn_realpath` | `Fs.realpath` | Empty string on failure |
| `mn_remove` | `Fs.remove` | |
| `mn_is_dir` | `Fs.is-dir` | |

Wall clock is **not** on `Fs`; see `std/time`.

### `std/time`

| Symbol | Platform wrapper | Notes |
|---|---|---|
| `mn_now_ms` | `Time.now-ms` | `CLOCK_REALTIME` epoch milliseconds |
| `mn_mono_ms` | `Sched.mono-ms` | `CLOCK_MONOTONIC` (native); virtual clock in the interpreter |

Durations, civil time, offsets, and formatting are pure Menard in `std/time`.
Deadlines and sleeps use `mn_mono_ms`, not wall time.

### `std/proc`

| Symbol | Platform wrapper | Notes |
|---|---|---|
| `mn_spawn` | `Proc.spawn` | `Result SpawnStatus SpawnError` |
| `mn_spawn_capture` | `Proc.spawn-capture` | `Result SpawnOutput SpawnError` |
| `mn_spawn_capture_timeout` | `Proc.spawn-capture-timeout` | `Result SpawnOutput SpawnError`; a positive `ms` deadline kills the child and returns `Err(TimedOut)` on expiry, `ms <= 0` means no deadline |

`SpawnStatus`: `Exited(Int)`, `Signalled(Int)`.  
`SpawnError`: `NotFound`, `NotExecutable`, `Permission`, `InvalidArgument`,
`TooManyArguments`, `TimedOut`, `Unsupported`.

## Dual host

Every seam symbol is implemented in the C runtime and in the TypeScript
interpreter host. Observable behaviour must agree; internals need not.

## Growing the ABI

1. Prefer a Menard Platform API in `stdlib/` when the capability is expressible
   without the OS.
2. Add `mn_*` only for OS contact (or irreducible runtime representation with a
   named hot client — placement rule / ADR 28).
3. Declare `extern` only in a seam module; wrap with `pub let`; document here;
   add `@test` on the wrapper (corpus only when pinning dual-host seam
   behaviour).
