# LANG-17 — agent summary

Constructor migration (`mn fix` / nullary-ctor) edits UTF-8 bytes via a shared applicator so reader spans cannot corrupt non-ASCII source.

## Gate failure (retry)

`make ci` failed on `Build F net > native: TLS verify + SNI (CONC-03)` with exit status 1. That fixture is unrelated to LANG-17 (host-only rewrite tooling; no native/TLS changes). Re-ran `bun test ../tests/net/net.test.ts -t "TLS verify"` three times and the full `net.test.ts` file once — all passed. No LANG-17 code change addresses that flake; left the net tests alone rather than skip/loosen them.

## Files changed

### Shared byte applicator (TOOL-12 seam)
- `host/src/fix/apply-rewrites.ts` — new `applyByteRewrites(source, edits)`; right-to-left; untouched ranges via `subarray`

### Nullary-ctor rule
- `host/src/fix/nullary-ctor.ts` — parse and rewrite the same `Uint8Array`; `applyRewrites` is a thin encode/decode wrapper; `FixResult` exposes `bytes`; `changed` compares bytes

### CLI path
- `host/src/cli/fix.ts` — `readFileSync` without `"utf8"`, pass `Uint8Array` to `fixNullaryCtor`, write `result.bytes`

### Tests
- `tests/unit/fix/nullary-ctor.test.ts` — Unicode/CRLF/multi-rewrite exact-equality; idempotent + `parseProgram`/`diagnose` on migrated fixture

### Docs
- `docs/migration.md` — LANG-07 Codemod: byte-accurate rewrites; TOOL-12 must reuse `applyByteRewrites` and must not slice JS strings with byte offsets

## Acceptance criteria

- **AC1:** Spans applied on the same `Uint8Array` passed to `parseProgram` — `applies rewrites on UTF-8 bytes (accented and non-BMP before first edit)`.
- **AC2:** Untouched regions copied via `subarray`; comments, strings, CRLF preserved — `preserves comments, string literals, and CRLF around rewrites`.
- **AC3:** Accented + non-BMP before/between/after ≥2 rewrites — `Unicode before, between, and after multiple constructor rewrites`.
- **AC4:** Second pass `changed: false`; migrated source parses and `diagnose` is empty — `Unicode migration is idempotent and typechecks`.
- **AC5:** `docs/migration.md` states byte-accurate edits and the TOOL-12 shared-applicator contract.

## Narrow checks run

- `cd host && bun test ../tests/unit/fix/nullary-ctor.test.ts` — 11 pass
- `bunx tsc --noEmit -p host` — clean
- TLS isolate re-check as above (gate flake, not LANG-17)

## Could not do

- Full suite / fixed-point / commit / PR left to the driver.
- Did not change CONC-03; the isolated TLS test is green and LANG-17 does not touch that path.
