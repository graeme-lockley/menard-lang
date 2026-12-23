# CONC-18 — agent summary

## Files changed

### HTTP implementation
- `stdlib/http.mnd` — measure header block through `\r\n\r\n` only; add `read-request-timeout` / `read-request-timeout-limits` and route `read-request` through them; drop unbounded `read-headers` / `read-body`; thread `Limits.max-headers` into `finish-response`; case-insensitive `set-owned-header` for serializer-owned `Host` / `Content-Length` / `Content-Type`.

### Regressions
- `tests/http/hygiene.mnd` — CONC-18 cases: conflicting-case serialization, exact-boundary, oversized-header, combined-vs-split, slow-peer `read-request-timeout`, client-response-limit.
- `tests/http/http.test.ts` — expect 16 ones from the hygiene fixture.

### Docs
- `docs/stdlib.md` — document `read-request-timeout*`; public read paths take relative-ms deadlines + `Limits` during accumulation.
- `docs/security.md` — public serve/request/read paths take relative-ms deadlines.

## Acceptance criteria

- **AC1:** `read-request` / `read-request-timeout` / `read-request-timeout-limits` use timed+limited accumulation; hygiene slow-peer expects timeout/error under a 50 ms budget.
- **AC2:** `read-headers-until` rejects iff `at + 4 > max-block`; exact-boundary (block == cap + body in same write → 200) and oversized-header (→ 431) in hygiene.
- **AC3:** combined-vs-split in hygiene: same near-cap wire accepted identically when body is combined vs sent after the terminator.
- **AC4:** `finish-response` / `request-timeout-limits` pass `Limits.max-headers` (no hardcoded 1000); client-response-limit expects `HeaderLimit`.
- **AC5:** `set-owned-header` strips case-insensitive matches before setting authoritative `Host` / `Content-Length` / `Content-Type`; conflicting-case hygiene + `@test` oracles on `format-request` / `format-response`.
- **AC6:** All five named CONC-18 regressions plus combined-vs-split are in hygiene; TS ones-count updated to 16.

## Could not do

- Nothing in scope left undone. Did not run full suite / commit / PR (driver-owned).
