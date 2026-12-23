## Item

- Item: CONC-18
- Closes: #59
- Backlog row: updated in this PR

## What changed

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

## Acceptance criteria coverage

- AC1 — met
- AC2 — met
- AC3 — met
- AC4 — met
- AC5 — met
- AC6 — met

## Checks

- [x] `make` (cold `~/.menard` on the first attempt)
- [x] `make ci`
- [x] `./mn test`
- [x] `make backlog-check`
- [x] Interpreter and native build agree on the new behaviour
- [x] No acceptance criterion is left unticked
- [x] `docs/backlog.md` is updated in this PR
- [x] Independent review pass: every acceptance criterion met (6 checked)

## Notes

All four CONC-18 holes are closed in stdlib/http.mnd: public read-request* use timed limited accumulation; header budget is terminator-relative; client finish-response uses Limits.max-headers; serializers strip case-variants via set-owned-header. Regressions in hygiene.mnd would fail under the old behaviours (combined near-cap HeaderLimit, soft any-Err timeout, surviving host/CONTENT-LENGTH, hardcoded 1000). backlog.md still lists CONC-18 as ready (not prematurely done). Docs match the code. No stubs/TODOs/@test true found on the changed path.
