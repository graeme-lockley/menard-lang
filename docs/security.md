# Menard — Security notes

Unsafe boundary and network policy for contributors and auditors. Disclosure,
supported versions, and the high-level threat model are in the root
[SECURITY.md](../SECURITY.md).

CONC-03 owns TLS verify-by-default; CONC-04 owns HTTP limits and the DoS model;
CONC-16 owns HTTP connection admission and scheduler timer capacity.
OTH-05 records them as standing policy. FFI bridge rules live in
[design/ffi.md](design/ffi.md); the SQLite example is the proving ground under
[examples/ffi/sqlite/](../examples/ffi/sqlite/).

## Unsafe boundary

Menard’s memory-safety claim stops at the C seam. Everything below is trusted
and must be authored carefully.

### Pointer lifetimes

Foreign and runtime C code that hands data to Menard must **copy into `Str`**
(or another Menard value) before returning. Free C buffers in the bridge before
the Menard call returns. Do not keep a long-term alias from C into the Menard
heap without a rooted lifetime story — the collector moves and reclaims.

### `Str` is bytes

`Str` is arbitrary bytes, including interior NULs. Treat it as a byte vector,
not a C string. Bridges that call libc APIs must decide explicitly how NULs and
lengths are handled; never assume a trailing `'\0'` is the only terminator.

### Buffer ownership

Ownership crosses the boundary once: C allocates and frees its buffers; Menard
owns heap objects after the copy. Shared mutable views across the FFI line are
out of scope until a separate ADR says otherwise.

### No-shell-string

There is no shell-string spawn. Process execution is **`std/proc` argv only**
(`Proc.spawn` / `Proc.spawn-capture` with `List Str`). Quoting, globbing, and
implicit `PATH` lookup are refused permanently (§2.15).

### Native-only interpreter boundary

Network and TLS (`std/net`, `std/http`) are **native-only**: the TypeScript
interpreter returns `Err(Unsupported)` for those ops (CONC-10). Foreign `/ffi/`
symbols stay unbound in the interpreter. Dual-host agreement is not claimed for
net or FFI; seam `mn_*` symbols that are not net/FFI remain dual-host.

## HTTP DoS model (`std/http`)

Menard HTTP/1.1 is a **one-shot** Content-Length server/client: no keep-alive,
no pipelining, no chunked transfer. That removes request-smuggling via leftover
bytes on a reused connection — extra body bytes are discarded when the fd closes.

Default caps (overridable via `Http.Limits`):

| Cap | Default | On exceed |
| --- | ---: | --- |
| Request line | 8 KiB | 431, connection closed |
| Header block | 64 KiB | 431, connection closed |
| Header count | 100 | 431, connection closed |
| Body (`Content-Length`) | 8 MiB | 413 before body allocation |

`Content-Length` is parsed with `Int.from-str` and checked against `max-body`
**before** the body is read. Conflicting duplicate `Content-Length` values and a
missing `Host` on HTTP/1.1 are **400**. Header names are matched case-insensitively
(lowercased on parse). Duplicate header names are **last-wins** (including
`Set-Cookie`).

Every public serve/request/read path takes a **relative millisecond deadline**
(CONC-02). A stalled peer cannot hold a connection forever; timed-out I/O
surfaces as `NetErr(Timeout)` (or the connection is dropped on the server).

**Operational limits (CONC-16).** HTTP active connections are bounded by
`Http.ServerConfig(conn-ms, limits, max-connections)`. The default
`default-max-connections()` is **128**, and `default-server-config()` pairs it
with the 30s deadline and default `Limits`.
`serve-config(port, config, handler)` and
`serve-on-config(listener, config, handler)` expose the configurable loop;
existing `serve-*` entry points keep that default admission bound, and
`Limits` stays unchanged. Values below one clamp to one.

At capacity the accept loop **applies backpressure**: it parks on a scheduler
wait-cell gate instead of accepting or writing a 503, so the kernel listen
backlog queues excess connections. `Net.listen` requests a backlog of **128**;
the kernel holds pending connections there until a slot frees or the peer gives
up. Each admitted connection runs under a wrapper whose `defer` decrements the
active count and wakes the accept loop on every exit — success, malformed
request, read/write timeout, or cancellation. Active tasks and timers therefore
stay bounded by `max-connections` (plus the finite OS backlog), and stalled
clients cannot starve existing clients once their deadline releases a slot.

Two process-wide ceilings remain honest limits:

- **Net waiter table — 256 slots.** `runtime/src/net.c` caps parked socket
  waiters at `MAX_NET_WAITERS 256`. The default 128 HTTP admission limit sits
  below that ceiling, leaving headroom, but configuring `max-connections` above
  256 or mixing many stalled HTTP connections with other parked sockets can
  exhaust the table. That returns the typed `IoError.Other(ENOMEM)` (wrapped by
  HTTP reads as `NetErr(Other(ENOMEM))`), not a panic; growing the net waiter
  table is not part of CONC-16.
- **Scheduler timer heap — dynamic growth.** Scheduler deadlines (process-wide
  sleeps, joins, and HTTP/TLS I/O timeouts, not HTTP-only) live in a
  heap-allocated `MnTimer` array in `runtime/src/task.c`. `timer_reserve` doubles
  capacity through `realloc` before `timer_arm` inserts, so ordinary capacity no
  longer panics at the old fixed 256 entries. A failed `realloc` remains a hard
  OOM `mn_panic("mn_task: timer table full")` because there is no recovery path
  without a timer slot. The host interpreter grows its timer list dynamically
  too, so both hosts agree past 256 concurrent timers.

The DoS model is: reject oversized request-line / header / body traffic early,
bound header cardinality, bound wall time with deadlines, and bound active
connections with backpressure — not infinite buffering, unbounded task growth,
or an unbounded timer table for untrusted peers.

## Documentation server (`mn doc`)

`mn doc` is a local developer documentation server. It is **not** a general
purpose file server and has no authentication or TLS.

- **Loopback default and exact hosts.** The server binds `127.0.0.1:8080` by
default through `Net.listen-host`; `--port 0` selects an ephemeral port. The
`--host` option accepts an exact IPv4 address or `localhost`; wildcards
(`0.0.0.0`, `::`, `[::]`) and invalid hostnames are rejected with exit code 2
before a socket is bound. Because there is no auth or TLS, binding to a
non-loopback address exposes an unauthenticated plaintext service to that
network and is a deliberate operator choice, not a supported deployment mode.

- **Allow-listed routes.** Only `/`, `/module/<id>`, `/source/<id>`,
`/search.json`, `/version` and the fixed `/assets/<name>` files are served.
Module and source ids are matched against the loaded documentation model and
fixed assets are read at startup from `assets/doc/`; request paths are never
joined to the filesystem. `GET` and `HEAD` only; other methods receive `405`
with `Allow: GET, HEAD`. Traversal attempts (`..`, `%2e%2e`, encoded slash,
backslash, duplicate slash, trailing slash) and unknown paths return an HTML
`404` without reading a file. There are no write endpoints, and all rendered
doc text and source lines are HTML-escaped. `--static` only writes to its
explicit destination using fixed relative paths; `--check` never binds or
writes.

- **HTTP limits and admission.** The server uses
`Http.default-server-config()`: the default `Http.Limits` bound the request
line (8 KiB), headers (64 KiB and 100 headers) and `Content-Length` body (8
MiB, rejected before allocation); each connection has the default 30 s
deadline; and active connections are limited to the default 128 with
accept-loop backpressure (CONC-16). Connections are one-shot
Content-Length/close with no keep-alive or chunked transfer.
`/version` is sent with `Cache-Control: no-store`.

- **Watch polling.** `--watch` is a local `Fs.mtime` poller every 250 ms; pages
poll `/version` about once a second with `cache: no-store` and reload on a
changed version. There is no WebSocket, server push, or client-supplied path
in the refresh loop.

**Sustained-server readiness (AC12).** The doc server is not claimed
dependable for long-running use until CONC-15 (task/wait-cell reclamation) and
CONC-16 (connection admission and timer capacity) are done; both are now
current. The dimensions a many-short-connection doc-server test bounds are:
active HTTP connections (default 128 plus the finite OS backlog), per-request
task records and wait cells (retired on safe points after each one-shot
connection closes), scheduler timers for request deadlines (released when the
connection retires), and retained heap (per-request HTML/JSON bodies become
unreachable after the response). `tests/tool/doc-serve.test.ts` exercises many
short connections through the default admission path and names these
dimensions; `tests/http/serve-lifetime.test.ts` is the CONC-15/CONC-16
steady-state proof.

## TLS policy (`std/net`)

TLS is **native-only** (interpreter → `Err(Unsupported)`). OpenSSL backs the seam.

**Default client** (`Net.tls-client(fd, host)` / `tls-client-timeout`):

- Peer certificate required (`SSL_VERIFY_PEER`)
- Chain verified against the **system trust store** (`SSL_CTX_set_default_verify_paths`)
- Hostname checked (`X509_VERIFY_PARAM_set1_host`) for `host`
- **SNI** sent (`SSL_set_tlsext_host_name`) for `host`
- Failures follow the typed mapping below (CONC-19); OpenSSL error text is
  never printed to the program’s stdout/stderr

**Typed failure mapping** (reuse existing `IoError` tags; no separate `TlsError`):

| Outcome | `IoError` |
| --- | --- |
| Chain / hostname / missing peer certificate | `TlsVerifyFailed` |
| TLS protocol failure during handshake (`SSL_ERROR_SSL`, non-verify, not unexpected EOF) | `TlsHandshakeFailed` |
| Transport during handshake (syscall / abrupt peer close / unexpected EOF / `SSL_ERROR_ZERO_RETURN`) | `Other(errno)` (`errno` if set, else `EIO`) |
| Clean TLS shutdown on read (`SSL_ERROR_ZERO_RETURN`) | `Ok("")` (EOF) |
| Abrupt close / reset / truncated TLS record on read | `Other(errno)` / `Other(EIO)` — never `Ok("")` |
| Park deadline | `Timeout` |
| Park cancel | `Other(-1)` |

Nonpositive TLS read results are classified through `SSL_get_error` before treating
them as successful EOF. Useful transport errno is preserved; OpenSSL queue text is
drained and discarded.

**Insecure opt-out** (`Net.tls-client-insecure` / `tls-client-insecure-timeout`):
skips peer verification and hostname checking. **Development only** — never the
default. SNI is still sent so local SNI-aware servers work.

**Ops / test hooks** (env, not public Menard API):

| Env | Effect |
| --- | --- |
| `MENARD_TLS_CA_FILE` | Extra PEM trust roots loaded in addition to the system store |
| `MENARD_TLS_SNI_NAME` / `MENARD_TLS_SNI_CERT` / `MENARD_TLS_SNI_KEY` | Server SNI callback selects an alternate cert for the named host |

`tls-server` loads cert/key from paths; a missing path is `NotFound`. Handshakes
park via `mn_park_fd` (CONC-02) and do not block the mutator.
