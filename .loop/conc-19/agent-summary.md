# CONC-19 — Complete TLS failure classification

## Files changed

### Runtime (classification)
- `runtime/src/tls.c` — `SSL_get_error`-driven handshake/read mapper; clear/preserve `errno`; unexpected EOF (OpenSSL 3+ `SSL_R_UNEXPECTED_EOF_WHILE_READING`) → `Other`; only `SSL_ERROR_ZERO_RETURN` on read → `Ok("")`; keep `drain_openssl_errors()`.

### Docs (typed mapping)
- `docs/stdlib.md` — Net TLS outcome table (verify / handshake / transport / EOF / timeout / cancel).
- `docs/security.md` — TLS policy failure mapping aligned with CONC-19.
- `docs/decisions.md` — CONC-19 entry refining CONC-03 (no new `IoError` tags).

### Tests
- `tests/net/tls-classify.mnd` — four native steps: clean shutdown, abrupt TCP close, truncated TLS record, handshake transport failure.
- `tests/net/net.test.ts` — `native: TLS failure classification (CONC-19)` with `MENARD_TLS_CA_FILE` and no OpenSSL/`panic` leak checks.

## Acceptance criteria

- **AC1:** Documented mapping in `docs/stdlib.md` + `docs/security.md`; handshake transport failures return `Other(errno|EIO)` instead of collapsing into `TlsHandshakeFailed` (`tls.c` + step 4).
- **AC2:** `tls_read_deadline` classifies all `n <= 0` via `SSL_get_error`; only `SSL_ERROR_ZERO_RETURN` → `Ok("")` (steps 1–3).
- **AC3:** Fixture covers clean `SSL_shutdown` EOF, abrupt TCP close, truncated TLS input, and TCP close during handshake; harness case wired in `net.test.ts`.
- **AC4:** `drain_openssl_errors()` retained; transport surfaces as `Other(errno)`; harness asserts stdout/stderr lack `error:` / `panic`.

## Narrow check

`cd host && bun test ../tests/net/net.test.ts` — 8 pass, 0 fail.

## Could not do

Nothing in scope. Full suite / commit / PR left to the driver as instructed.

## Note

OpenSSL 3+ reports abrupt peer close during handshake as `SSL_ERROR_SSL` + `SSL_R_UNEXPECTED_EOF_WHILE_READING` (not `SSL_ERROR_SYSCALL`). Mapper treats that reason as transport so AC1’s abrupt-close → `Other` mapping holds; docs mention it.
