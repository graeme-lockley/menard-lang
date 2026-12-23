# CONC-19 — Complete TLS failure classification

## Scope

- [`runtime/src/tls.c`](runtime/src/tls.c) — replace `map_handshake_failure` / read EOF short-circuit with an `SSL_get_error`-driven mapper; preserve `errno` on syscall failures; keep `drain_openssl_errors()` (no OpenSSL text).
- [`docs/stdlib.md`](docs/stdlib.md) (Net) and [`docs/security.md`](docs/security.md) (TLS policy) — document the typed outcome table.
- [`docs/decisions.md`](docs/decisions.md) — short CONC-19 entry refining the CONC-03 taxonomy (no new `IoError` tags).
- [`tests/net/tls-classify.mnd`](tests/net/tls-classify.mnd) + [`tests/net/net.test.ts`](tests/net/net.test.ts) — four native scenarios + harness case; assert no OpenSSL diagnostic text on stderr/stdout.

No changes to [`stdlib/io.mnd`](stdlib/io.mnd) / verify-by-default / SNI / interpreter `Unsupported` stubs.

## Typed mapping (chosen)

Reuse existing `IoError` variants. No new tags.

| Outcome | Classification | `IoError` |
| --- | --- | --- |
| Chain / hostname / missing peer | verify | `TlsVerifyFailed` |
| TLS protocol failure during handshake (`SSL_ERROR_SSL`, non-verify) | handshake | `TlsHandshakeFailed` |
| Transport during handshake (`SSL_ERROR_SYSCALL`, `SSL_ERROR_ZERO_RETURN`, abrupt peer close) | transport | `Other(errno)` (`errno` if set, else `EIO`) |
| Clean TLS shutdown on read (`SSL_ERROR_ZERO_RETURN`) | EOF | `Ok("")` |
| Abrupt close / reset / truncated record on read (`SSL_ERROR_SYSCALL` / `SSL_ERROR_SSL`) | transport | `Other(errno)` / `Other(EIO)` — never `Ok("")` |
| Park deadline | timeout | `Timeout` |
| Park cancel | cancel | `Other(-1)` (existing `mn_park_fd`) |

## Acceptance criteria → evidence

| AC | Change | Evidence (file:test) | Command |
| --- | --- | --- | --- |
| AC1 | Document verify / handshake / transport / timeout / cancel mapping in stdlib + security; implement mapper in `tls.c` so handshake transport is `Other(errno)`, not collapsed into `TlsHandshakeFailed` | `tests/net/tls-classify.mnd` (handshake-transport step) + docs checked in review | `cd host && bun test ../tests/net/net.test.ts` |
| AC2 | In `tls_read_deadline`, call `SSL_get_error` for all `n <= 0`; only `SSL_ERROR_ZERO_RETURN` → `Ok("")` | `tests/net/tls-classify.mnd` (clean-shutdown → `Ok("")`; abrupt/truncated → `Err(Other(_))`) | `cd host && bun test ../tests/net/net.test.ts` |
| AC3 | Four native steps: clean `SSL_shutdown` EOF; abrupt TCP close/reset without shutdown; truncated TLS bytes after handshake; TCP close during handshake → `Other` | `tests/net/tls-classify.mnd` steps + `native: TLS failure classification (CONC-19)` in `net.test.ts` | `cd host && bun test ../tests/net/net.test.ts` |
| AC4 | Keep `drain_openssl_errors()`; map transport via `Other(errno)`; harness asserts stdout/stderr lack OpenSSL `error:` / panic text | `tests/net/net.test.ts` (`not.toContain("error:")` / `"panic"`) | `cd host && bun test ../tests/net/net.test.ts` |

## Steps

1. **Red — fixture + harness.** Add `tests/net/tls-classify.mnd` (same Task/Sched/ephemeral-port pattern as [`tests/net/tls-verify.mnd`](tests/net/tls-verify.mnd)):
   - **Clean shutdown:** server `tls-server` then `tls-close` (drives `SSL_shutdown`); client `tls-read` → `Ok("")`.
   - **Abrupt close:** after handshake, server `Net.close(conn)` without `tls-close`; client `tls-read` → `Err(Other(_))`, not `Ok("")`.
   - **Truncated TLS:** after handshake, server `Net.write(conn, partial_record_bytes)` then `Net.close(conn)`; client `tls-read` → `Err(Other(_))`.
   - **Handshake transport:** accept then `Net.close(conn)` with no `tls-server`; client `tls-client` → `Err(Other(_))`, not `TlsHandshakeFailed` / `TlsVerifyFailed`.
   - Print step markers `1`–`4` on success. Wire `net.test.ts` with `MENARD_TLS_CA_FILE`, `skipIf(!clang)`, and no-leak stderr checks.
2. **Green — `tls.c`.**
   - Extend classification to take `(SSL *, int ssl_ret)` via `SSL_get_error`.
   - `handshake_loop`: WANT_* park unchanged; on terminal error, if verify failed → `TlsVerifyFailed`; else if `SSL_ERROR_SSL` → `TlsHandshakeFailed`; else → `Other(errno)` (clear/check `errno` around the OpenSSL call).
   - `tls_read_deadline`: remove the `n == 0` → `Ok("")` short-circuit; classify all `n <= 0` with `SSL_get_error` per the table above; WANT_* park unchanged.
   - Always `drain_openssl_errors()` before returning typed errors.
3. **Docs.** Mapping table in `docs/stdlib.md` Net and `docs/security.md` TLS; CONC-19 note in `docs/decisions.md` (refine CONC-03; still reject collapsing all TLS failures into one tag).
4. **Narrow check.** Run only `bun test ../tests/net/net.test.ts` (and the new fixture via that harness). Do not run the full suite.

## Agreement and regression

- **Interpreter / native:** Classification is native-only. Interpreter keeps `Err(Unsupported)` ([`host/src/interp/eval.ts`](host/src/interp/eval.ts)); surface/`IoError` tags unchanged so both hosts still typecheck the same programs. Existing `inter: TLS module loads…` case stays the agreement check — no oracle for TLS (already excluded).
- **Regression:** Abrupt-close and truncated steps would have failed under today’s `n == 0` → `Ok("")` path; handshake-transport would have failed under today’s always-`TlsHandshakeFailed` mapper.

## Out of scope

- Changing verify-by-default, SNI, trust store, or `tls-client-insecure`.
- New `IoError` variants or a separate `TlsError` type.
- Interpreter virtual TLS / oracle inclusion of `tests/net`.
- HTTP (`CONC-18`), security-policy write-up beyond the TLS mapping (`OTH-05`), write-path redesign beyond sharing the same errno-preserving drain on existing `Other(EIO)` failures if touched incidentally.
- Full-suite / `make ci` (driver owns the gate).
