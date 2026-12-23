# LANG-17 — Constructor migration must preserve Unicode source

## Scope

- [`host/src/fix/apply-rewrites.ts`](host/src/fix/apply-rewrites.ts) (new) — shared `applyByteRewrites(bytes, rewrites)` that copies `Uint8Array` slices and inserts UTF-8-encoded replacements; rewrites applied right-to-left (or built left-to-right from sorted spans). This is the TOOL-12 inheritance seam.
- [`host/src/fix/nullary-ctor.ts`](host/src/fix/nullary-ctor.ts) — stop slicing the JS string in `applyRewrites`; parse and edit the same `Uint8Array`. Keep `FixResult.source` as a decoded string for existing callers; `changed` compares before/after bytes (or equivalent decode).
- [`host/src/cli/fix.ts`](host/src/cli/fix.ts) — read files as raw bytes (`readFileSync` without `"utf8"`), pass `Uint8Array` into `fixNullaryCtor`, write the edited bytes back so the CLI path never reinterprets offsets as string indices.
- [`tests/unit/fix/nullary-ctor.test.ts`](tests/unit/fix/nullary-ctor.test.ts) — Unicode / CRLF / multi-rewrite / idempotent+typecheck coverage (existing unit home; no `tests/fix/` tree today).
- [`docs/migration.md`](docs/migration.md) — LANG-07 Codemod note: rewrites are byte-accurate against reader spans; TOOL-12 must reuse the same applicator contract.

Chosen approach: **edit bytes**, matching [`host/src/reader/span.ts`](host/src/reader/span.ts). Do not translate byte→UTF-16 indices (non-BMP surrogates make that easy to get wrong).

Bug today:

```122:127:host/src/fix/nullary-ctor.ts
export function applyRewrites(source: string, rewrites: NullaryRewrite[]): string {
  let out = source;
  for (const r of rewrites) {
    out = out.slice(0, r.start) + r.name + out.slice(r.end);
  }
  return out;
}
```

## Acceptance criteria → evidence

| AC | Change | Evidence (file:test) | Command |
| --- | --- | --- | --- |
| AC1 | `applyByteRewrites` + `fixNullaryCtor` apply span `start`/`end` to the same `Uint8Array` passed to `parseProgram` | `tests/unit/fix/nullary-ctor.test.ts`: `applies rewrites on UTF-8 bytes (accented and non-BMP before first edit)` | `cd host && bun test ../tests/unit/fix/nullary-ctor.test.ts` |
| AC2 | Unrelated regions copied via `subarray`; no string re-lex of comments/strings/line endings | same file: `preserves comments, string literals, and CRLF around rewrites` | `cd host && bun test ../tests/unit/fix/nullary-ctor.test.ts` |
| AC3 | Fixture with accented + non-BMP text before, between, and after ≥2 nullary rewrites (`None()`, `Red()`, …) | same file: `Unicode before, between, and after multiple constructor rewrites` | `cd host && bun test ../tests/unit/fix/nullary-ctor.test.ts` |
| AC4 | Second `fixNullaryCtor` reports `changed: false`; migrated source `parseProgram` + `diagnose`/`typecheckForms` succeed for a small typed snippet | same file: `Unicode migration is idempotent and typechecks` (extend existing idempotence) | `cd host && bun test ../tests/unit/fix/nullary-ctor.test.ts` |
| AC5 | LANG-07 Codemod section states byte-accurate edits; names shared applicator / TOOL-12 contract | `docs/migration.md` Codemod paragraph (manual read in PR) | `grep -n 'byte' docs/migration.md` |

## Steps

1. Add failing Unicode/CRLF/multi-rewrite tests in `tests/unit/fix/nullary-ctor.test.ts` that assert exact source equality after rewrite (comments with `café` / non-BMP like `𝄞` or an emoji, `
` endings, multiple `Name()` sites). Confirm they fail on current string slicing.
2. Add `host/src/fix/apply-rewrites.ts` exporting `applyByteRewrites(source: Uint8Array, edits: { start: number; end: number; replacement: Uint8Array }[]): Uint8Array`. Sort or require right-to-left; copy untouched ranges with `subarray`.
3. Wire `nullary-ctor.ts`: encode once, parse that buffer, map each rewrite’s `name` through `TextEncoder`, call `applyByteRewrites`, decode for `FixResult.source`. Remove string `slice` applicator (thin wrapper OK if tests/callers still say `applyRewrites`).
4. Update `runFix` to read/write bytes so the CLI uses the same buffer identity as the parser.
5. Add the AC4 idempotent + `diagnose` assertion on the migrated Unicode fixture (pattern from `tests/unit/type/nullary-call.test.ts` / `pipeline.diagnose`).
6. Document in `docs/migration.md` under LANG-07 Codemod: edits use reader byte spans via the shared byte applicator; TOOL-12 rules must not slice JS strings with those offsets.

Each step leaves the host tree typecheckable; iterate with the unit file only.

## Agreement and regression

- **Agreement.** `mn fix` / nullary-ctor is host-only tooling; there is no native rewrite path. No interpreter↔native gate change. Confirm host still typechecks the migrated fixture via `diagnose`.
- **Regression.** The AC3 exact-equality test (non-ASCII before the first rewrite plus a second rewrite later) is the test that fails on today’s `String.prototype.slice` and passes after byte edits.

## Out of scope

- LANG-07 semantics (`E_TYPE_NULLARY_CALL`, pattern skipping, payload/zero-arg exclusions).
- Implementing TOOL-12 rules; only leave the shared byte applicator + doc contract.
- Changing `rewriteNullaryCallsText` (regex, not span-based; not the corrupting path).
- Full-suite / fixed-point runs (driver owns the gate).
- New decision in `docs/decisions.md` (none governs rewrite offsets today; span contract already lives in `span.ts` / spec).
