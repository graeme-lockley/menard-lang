# OTH-05 — Security policy: TLS, HTTP, FFI, disclosure

## Scope

| File | Change |
| --- | --- |
| [`SECURITY.md`](SECURITY.md) (new, repo root) | Supported versions; private disclosure; threat model; out of scope. Threat model states: memory safety inside Menard; C/FFI and OpenSSL are trusted; dependency integrity = checksummed fetches and no compile-time network by default (OTH-04 owns enforcement); today's `github:` cache-miss fetch is an acknowledged gap. |
| [`docs/security.md`](docs/security.md) | Promote from Phase 0 notes to the unsafe-boundary doc: pointer lifetimes, `Str` as bytes, buffer ownership, no-shell-string (`Proc.spawn` argv only), keep/refresh TLS + HTTP + native-only sections already present. Link root `SECURITY.md`. |
| [`docs/menard-spec.md`](docs/menard-spec.md) §2.7 (and the matching §2.15 / ambient-boundary sentences that still list only sys/io/fs/proc/time) | Add `sched` and `net` so the written confinement matches the lint and [`docs/runtime-abi.md`](docs/runtime-abi.md). |
| [`docs/design/ffi.md`](docs/design/ffi.md) | Seam table includes `sched`/`net`; SQLite proving-ground + C-library safety note; machine-checkable FFI `extern` inventory table (`sql_*`). |
| [`examples/ffi/sqlite/README.md`](examples/ffi/sqlite/README.md) | Short note: Menard GC does not make libsqlite3 memory-safe; trust the C library and the bridge. |
| [`README.md`](README.md) | Link `SECURITY.md` (and optionally `docs/security.md`) in the docs layout. |
| [`docs/README.md`](docs/README.md) | Link `security.md`. |
| [`docs/decisions.md`](docs/decisions.md) | Short ADR: security policy docs + §2.7 seam list includes `sched`/`net`; dependency checksums deferred to OTH-04. |
| [`tests/unit/repo/security.test.ts`](tests/unit/repo/security.test.ts) (new) | Doc/policy assertions (pattern: [`tests/unit/repo/license.test.ts`](tests/unit/repo/license.test.ts)). |
| [`tests/unit/host/extern-lint.test.ts`](tests/unit/host/extern-lint.test.ts) | Extend: every seam `extern` name appears in `docs/runtime-abi.md`; every `/ffi/` `extern` name appears in `docs/design/ffi.md` inventory. |

No runtime, stdlib behaviour, or OpenSSL code changes. CONC-03/04/10/18 already ship the TLS/HTTP rules; this item makes them policy and auditable.

**AC7 default:** state the checksum / offline-by-default *policy* in `SECURITY.md` and document that OTH-04 implements it; do **not** build `deps.mnd`. Evidence is the policy text + a test that requires those phrases (and an explicit “enforced by OTH-04” gap sentence). Implementing checksums here would be OTH-04/TOOL-09/10.

## Acceptance criteria → evidence

| AC | Change | Evidence (file:test) | Command |
| --- | --- | --- | --- |
| AC1 | Root `SECURITY.md` with supported versions (tip of `main` / unreleased until OTH-09), disclosure (GitHub private vulnerability reporting), threat model, out of scope | `tests/unit/repo/security.test.ts`: `SECURITY.md` contains Supported / Disclosure / Threat model / Out of scope + checksum + trusted-C/FFI/OpenSSL wording | `cd host && bun test ../tests/unit/repo/security.test.ts` |
| AC2 | Expand `docs/security.md` unsafe boundary (pointers, `Str` bytes, ownership, no-shell-string, TLS, HTTP, native-only) | same file: asserts those section headings/phrases in `docs/security.md` | `cd host && bun test ../tests/unit/repo/security.test.ts` |
| AC3 | Audit stdlib `extern` (already only seam); reconcile §2.7/`§2.15` with lint (`sys`…`net` + `/ffi/`) | `tests/unit/host/extern-lint.test.ts`: location + `mn_*` rules; security test: `menard-spec.md` §2.7 lists `sched` and `net` | `cd host && bun test ../tests/unit/host/extern-lint.test.ts ../tests/unit/repo/security.test.ts` |
| AC4 | TLS policy already in `docs/security.md` / Net; keep accurate and linked from `SECURITY.md` | security test: verify / hostname / SNI / system trust / insecure opt-out phrases | `cd host && bun test ../tests/unit/repo/security.test.ts` |
| AC5 | HTTP policy already in `docs/security.md`; keep caps, last-wins, deadlines, DoS model | security test: 8 KiB / 64 KiB / 8 MiB / last-wins / deadline phrases | `cd host && bun test ../tests/unit/repo/security.test.ts` |
| AC6 | SQLite README + `ffi.md` proving-ground + C-lib safety; seam table + inventory consistent | security test: sqlite README + `ffi.md` contain proving-ground and C-safety notes | `cd host && bun test ../tests/unit/repo/security.test.ts` |
| AC7 | `SECURITY.md` states checksummed deps + no network at compile by default; gap owned by OTH-04 (no `deps.mnd` here) | security test: those policy phrases + OTH-04 ownership sentence | `cd host && bun test ../tests/unit/repo/security.test.ts` |
| AC8 | `README.md` → `SECURITY.md`; lint: every `extern` in seam/`/ffi/`; every symbol has a doc entry (`runtime-abi.md` or `ffi.md` inventory) | `license`-style README link test; extended `extern-lint.test.ts` doc-entry coverage | `cd host && bun test ../tests/unit/repo/security.test.ts ../tests/unit/host/extern-lint.test.ts` |

## Steps

1. Add root [`SECURITY.md`](SECURITY.md) (Supported versions, Reporting a vulnerability, Threat model, Out of scope). Cross-link [`docs/security.md`](docs/security.md). State dependency checksum / offline compile as policy; name OTH-04 as the enforcement item; do not claim the current `github:` fetch is already safe.
2. Expand [`docs/security.md`](docs/security.md): new **Unsafe boundary** sections (pointer lifetimes — copy into `Str`, free C buffers before return, no long-term heap alias; `Str` is arbitrary bytes / NULs; buffer ownership; no-shell-string → `std/proc` argv only). Keep HTTP DoS + TLS sections; point at CONC-03/04 decisions. Link FFI guide and SQLite example.
3. Reconcile confinement text: update §2.7 (and stale four-/five-module sentences in §2.15 / ambient prose) in [`docs/menard-spec.md`](docs/menard-spec.md) to `sys`, `io`, `fs`, `proc`, `time`, `sched`, `net` + `/ffi/`. Align [`docs/design/ffi.md`](docs/design/ffi.md) seam table the same way; add FFI `extern` inventory for current `sql_*` symbols.
4. Annotate [`examples/ffi/sqlite/README.md`](examples/ffi/sqlite/README.md) with C-library safety; ensure `ffi.md` §1.1 / proving-ground text matches.
5. Link from [`README.md`](README.md) and [`docs/README.md`](docs/README.md); record a short decision in [`docs/decisions.md`](docs/decisions.md).
6. Add [`tests/unit/repo/security.test.ts`](tests/unit/repo/security.test.ts) and extend [`tests/unit/host/extern-lint.test.ts`](tests/unit/host/extern-lint.test.ts) for doc-entry coverage (parse `extern Name(` from seam and `/ffi/` trees; require `Name` substring in the matching doc). Run the two bun test commands above — not the full suite.

## Agreement and regression

- Interpreter vs native: unchanged. Network/TLS remain native-only (`Err(Unsupported)` in the interpreter); FFI foreign symbols remain unbound. Document that boundary in `docs/security.md`; do not claim dual-host agreement for net/FFI.
- Seam `mn_*` symbols stay dual-host; this item does not add or change them. The new tests would have caught a missing `SECURITY.md` link, a seam/`extern` without a `runtime-abi.md`/`ffi.md` entry, or §2.7 still omitting `sched`/`net`.

## Out of scope

- Implementing OTH-04 (`deps.mnd`, checksums, `--offline`).
- Changing TLS/HTTP runtime behaviour (CONC-03/04/18/19).
- Connection admission / timer capacity (CONC-16).
- Full DOC-02 specification rewrite beyond the §2.7/`extern` list reconciliation named here.
- GitHub Security Advisories product setup beyond documenting the process in `SECURITY.md`.
