# CONC-18 — agent summary (review gap fix)

## What changed this pass

- `tests/http/hygiene.mnd` — tighten the slow-peer `read-request-timeout` regression so it actually proves the 50 ms deadline:
  - Peer stays silent for 2000 ms (well past the budget), so a close-driven `Err` cannot race in.
  - Success requires specifically `Err(Http.NetErr(Timeout))`, not any `Err`.
  - Elapsed wall time via `Sched.mono-ms()` must be `< 200` ms (fires on the 50 ms budget, not after peer close).

Prior pass already closed the stdlib/docs holes (`read-headers-until` through terminator; public `read-request-timeout*`; `finish-response` uses `Limits.max-headers`; `set-owned-header`; docs). No further stdlib edits this pass.

## Review gap → how satisfied

| Gap | Fix |
| --- | --- |
| slow-peer treated any `Err` as success; peer closed after 400 ms, so unbounded `Net.read` until close would still print `1` | Require `NetErr(Timeout)` + elapsed `< 200`; peer hold 2000 ms. Unbounded wait-until-close would return `Closed`/`Incomplete` after ~2 s (or hang) and fail the ones-count. |

## Acceptance criteria

- **AC1:** Public `read-request*` accumulate under deadline+`Limits`; slow-peer now asserts `Timeout` within ~200 ms under a 50 ms budget.
- **AC2–AC5:** Unchanged from prior pass (measurement, partitions, client `max-headers`, case-insensitive owned headers) — already met.
- **AC6:** Same five CONC-18 hygiene cases + combined-vs-split; slow-peer is now an effective deadline check. TS still expects 16 ones.

## Check run

- `cd host && bun test ../tests/http/http.test.ts` — pass (hygiene ones-count intact).

## Could not do / left to driver

- Full suite / commit / PR (driver-owned).
