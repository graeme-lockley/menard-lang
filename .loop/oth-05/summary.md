# OTH-05 — agent summary

Security policy docs (TLS, HTTP, FFI, disclosure); §2.7 seam list reconciled with lint; no runtime changes.

## Files changed

### Policy / disclosure
- `SECURITY.md` — new: supported versions, GitHub private disclosure, threat model, out of scope; checksum/offline policy with OTH-04 gap
- `docs/security.md` — unsafe boundary (pointers, `Str` bytes, ownership, no-shell-string, native-only) plus kept TLS/HTTP sections; links root `SECURITY.md`

### Spec / design / example
- `docs/menard-spec.md` — §2.7, §2.11.B, §2.15, risks, definition-of-done: seam list includes `sched`/`net`
- `docs/design/ffi.md` — seam table adds `sched`/`net`; proving-ground + C-safety note; `sql_*` inventory table
- `docs/runtime-abi.md` — expand net/TLS rows to full `mn_*` symbol names (doc-entry lint)
- `examples/ffi/sqlite/README.md` — proving ground + Menard GC does not make libsqlite3 memory-safe

### Links / ADR
- `README.md` — Security section + layout rows for `SECURITY.md` / `docs/security.md`
- `docs/README.md` — link `security.md`
- `docs/decisions.md` — 2026-11-04 OTH-05 entry; ADR 27 index includes `sched`/`net`

### Tests
- `tests/unit/repo/security.test.ts` — new policy/doc assertions (license.test pattern)
- `tests/unit/host/extern-lint.test.ts` — every seam/`/ffi/` `extern` name must appear in `runtime-abi.md` / `design/ffi.md`

## Acceptance criteria

- **AC1:** Root `SECURITY.md` has Supported / Reporting / Threat model / Out of scope + checksum + trusted C/FFI/OpenSSL — `security.test.ts`.
- **AC2:** `docs/security.md` unsafe boundary + TLS/HTTP/native-only — `security.test.ts`.
- **AC3:** Stdlib `extern` only in seam (existing lint); §2.7 lists `sched`/`net` — `extern-lint.test.ts` + `security.test.ts`.
- **AC4:** TLS verify / hostname / SNI / system trust / insecure opt-out — `docs/security.md` + `security.test.ts`.
- **AC5:** HTTP 8 KiB / 64 KiB / 8 MiB / last-wins / deadlines / DoS — `docs/security.md` + `security.test.ts`.
- **AC6:** SQLite proving-ground + C-safety in README and `ffi.md`; inventory consistent — `security.test.ts`.
- **AC7:** Checksum + no network at compile policy in `SECURITY.md`; enforced by OTH-04; `github:` cache-miss acknowledged gap — `security.test.ts` (no `deps.mnd`).
- **AC8:** `README.md` → `SECURITY.md`; seam/`/ffi/` location lint + doc-entry coverage — both test files.

## Evidence run
- `cd host && bun test ../tests/unit/repo/security.test.ts` — pass
- `cd host && bun test ../tests/unit/host/extern-lint.test.ts` — pass

## Could not do
- Full `make test` / `make ci` / `./mn test` / `make check-fixed-point` — driver-owned.
- Did not commit, stage, push, or open a PR.
- OTH-04 checksum / `--offline` / `deps.mnd` enforcement — explicitly out of scope (policy + gap sentence only).
