# LANG-17 — agent summary

Constructor migration (`mn fix` / nullary-ctor) now edits UTF-8 bytes via a shared applicator so reader spans cannot corrupt non-ASCII source.

## Files changed

### Shared byte applicator (TOOL-12 seam)
- `host/src/fix/apply-rewrites.ts` — new `applyByteRewrites(source, edits)`; right-to-left, `subarray` for untouched ranges

### Nullary-ctor rule
- `host/src/fix/nullary-ctor.ts` — parse and rewrite the same `Uint8Array`; `applyRewrites` is a thin encode/decode wrapper; `FixResult` exposes `bytes`; `changed` compares bytes

### CLI path
- `host/src/cli/fix.ts` — `readFileSync` without `"utf8"`, pass `Uint8Array` to `fixNullaryCtor`, write `result.bytes`

### Tests
- `tests/unit/fix/nullary-ctor.test.ts` — Unicode/CRLF/multi-rewrite exact-equality coverage; idempotent + `parseProgram`/`diagnose` on migrated fixture

### Docs
- `docs/migration.md` — LANG-07 Codemod: byte-accurate rewrites; TOOL-12 must reuse `applyByteRewrites` and must not slice JS strings with byte offsets

## Acceptance criteria

- **AC1:** `applyByteRewrites` + `fixNullaryCtor` apply span `start`/`end` on the same `Uint8Array` passed to `parseProgram` — covered by `applies rewrites on UTF-8 bytes (accented and non-BMP before first edit)`.
- **AC2:** Untouched regions copied via `subarray`; comments, string literals, and CRLF preserved — covered by `preserves comments, string literals, and CRLF around rewrites`.
- **AC3:** Accented + non-BMP text before, between, and after ≥2 rewrites — covered by `Unicode before, between, and after multiple constructor rewrites`.
- **AC4:** Second `fixNullaryCtor` reports `changed: false`; migrated source parses and `diagnose` is empty — covered by `Unicode migration is idempotent and typechecks`.
- **AC5:** `docs/migration.md` LANG-07 Codemod states byte-accurate edits and the TOOL-12 shared-applicator contract.

## Could not do

- Nothing outstanding for this item. Full suite / fixed-point / commit / PR left to the driver as instructed.
- Narrow check used: `cd host && bun test ../tests/unit/fix/nullary-ctor.test.ts` and `bunx tsc --noEmit -p host` (host Makefile has no `typecheck` target).
