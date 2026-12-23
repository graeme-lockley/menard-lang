# CONC-18 — Close remaining HTTP limit and serialization holes

## Scope

- [`stdlib/http.mnd`](stdlib/http.mnd) — fix `read-headers-until` measurement; route public request reading through timed+limited I/O (`read-request` / `read-request-timeout` / `read-request-timeout-limits`); thread full `Limits` into `finish-response`; case-insensitive replace of serializer-owned headers in `format-request` / `format-response` / `error-response`; drop unused unbounded `read-headers` / `read-body` once callers are gone.
- [`tests/http/hygiene.mnd`](tests/http/hygiene.mnd) + [`tests/http/http.test.ts`](tests/http/http.test.ts) — add CONC-18 regressions (conflicting-case serialization, exact-boundary, oversized-header, slow-peer on public read, client-response-limit); update expected `1\n` count in the TS harness.
- [`docs/stdlib.md`](docs/stdlib.md) — document `read-request-timeout*` and that public read paths take relative-ms deadlines + `Limits` during accumulation (match CONC-02 / serve-request pattern).
- [`docs/security.md`](docs/security.md) — one-line align: public read paths (not only serve/request) take relative-ms deadlines.

Do not reopen CONC-04’s completion record; do not change default caps or 431/413/400 policy.

**API shape (committed):** mirror `request` / `request-timeout` / `request-timeout-limits`:

```text
read-request-timeout-limits(fd, ms, limits) -> Result Request HttpError
read-request-timeout(fd, ms)                 -> … default-limits()
read-request(fd)                             -> … default-conn-deadline-ms() + default-limits()
```

Implementation reuses `read-headers-until` → `parse-request-head` → `complete-request` (same as `handle-conn`).

## Acceptance criteria → evidence

| AC | Change | Evidence (file:test) | Command |
| --- | --- | --- | --- |
| AC1 | Public read uses timed limited accumulation; `read-request*` take relative ms (CONC-02) | `tests/http/hygiene.mnd` slow-peer `read-request-timeout` → `NetErr(Timeout)` (or Incomplete/Closed under short budget) | `cd host && bun test ../tests/http/http.test.ts` |
| AC2 | `read-headers-until`: on terminator, compare `at + 4` (through `\r\n\r\n`) to `max-block`; body bytes past terminator do not consume header budget; body still gated by `max-body` / `Content-Length` | `tests/http/hygiene.mnd` exact-boundary (header block == cap + body in same write → 200) and oversized-header (block > cap → 431) | `cd host && bun test ../tests/http/http.test.ts` |
| AC3 | Same near-cap message accepted/rejected identically when body is in the header read vs a later write | `tests/http/hygiene.mnd` combined-vs-split partition pair (same wire bytes, two send schedules, same status) | `cd host && bun test ../tests/http/http.test.ts` |
| AC4 | `finish-response` / `request-timeout-limits` use `Limits.max-headers` (and header-block already via fixed `read-headers-until`); drop hardcoded `1000` | `tests/http/hygiene.mnd` client-response-limit: raw peer replies with more headers than client `Limits.max-headers` → `Err(HeaderLimit(_))` | `cd host && bun test ../tests/http/http.test.ts` |
| AC5 | Before `Map.set` of `Host` / `Content-Length` / serializer-owned `Content-Type`, strip matching keys case-insensitively (`Map.filter` + `ascii-lower`); emit one authoritative value | `tests/http/hygiene.mnd` conflicting-case: `format-request` / `format-response` with `"host"`/`"HOST"`/`"content-length"` variants → single wire header each | `cd host && bun test ../tests/http/http.test.ts` |
| AC6 | Regressions named above all present in the hygiene fixture; TS expects updated ones-count | `tests/http/http.test.ts` `"native: HTTP hygiene…"` | `cd host && bun test ../tests/http/http.test.ts` |

## Steps

1. **Fix `read-headers-until` measurement** — When `index-of("\r\n\r\n")` is `Some(at)`, reject iff `at + 4 > max-block`; return full `acc` (body remainder stays for `parse-request-head` / `finish-response`). When `None`, keep rejecting if `length(acc) > max-block` and size the next read from remaining header budget (`max-block - length(acc)`, still allowing a small terminator peek as today). Leave `parse-request-head`’s `block-len = length(head) + 4` as the second line of defense.
2. **Public timed read path** — Add `read-request-timeout-limits` / `read-request-timeout`; make `read-request` delegate with `default-conn-deadline-ms()` + `default-limits()`. Remove unbounded `read-headers` / `read-body` once unused.
3. **Client response limits** — Change `finish-response` to take `Limits` (or at least `max-headers`); call `parse-header-lines(..., max-headers)`. Destructure `Limits(_, max-block, max-headers, max-body)` in `request-timeout-limits` and pass through. Keep status/body handling otherwise unchanged.
4. **Serializer reserved headers** — Add a small helper (e.g. `set-owned-header(name, value, headers)`) that drops keys whose `ascii-lower` equals the owned name, then `Map.set` the authoritative Title-Case key used today (`Host`, `Content-Length`, `Content-Type` in `error-response`). Use it from `format-request`, `format-response`, and `error-response`.
5. **Regressions** — Extend [`tests/http/hygiene.mnd`](tests/http/hygiene.mnd) with the five CONC-18 cases (pure format checks + raw `Net` peers / tight `Limits` as above); bump the expected stdout ones-count in [`tests/http/http.test.ts`](tests/http/http.test.ts). Prefer sub-100 ms native deadlines for slow-peer (CONC-02 decision).
6. **Docs** — Update [`docs/stdlib.md`](docs/stdlib.md) API table/deadline blurb; align the “every public … path” sentence in [`docs/security.md`](docs/security.md).

## Agreement and regression

- HTTP I/O is native-only: prove AC1–AC4/AC6 on native via `http.test.ts` → `hygiene.mnd`. Keep existing inter check (`Http.request` → `NetErr(Unsupported)`).
- Pure serialization (AC5) runs in the same native fixture; optional `@test` on `format-request`/`format-response` if it strengthens the stdlib oracle without replacing the wire-count check.
- The regression that would have caught the holes: near-cap headers+body in one write (measurement), conflicting-case maps (serialization), `Limits(…, max-headers=N, …)` against a verbose response (client cap), and short-budget `read-request-timeout` against a silent peer (public deadline).

## Out of scope

- Reopening or reticking CONC-04; changing default `Limits` or status mapping.
- Keep-alive, pipelining, chunked encoding, multi-value header maps, new `Deadline` type.
- Deadline contract on `write-response` (spec targets request-reading + serialize hygiene).
- Full OTH-05 security policy rewrite; OTH-03 corpus expansion.
- Full-suite / bootstrap gate (driver-owned).
