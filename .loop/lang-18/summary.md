# LANG-18 — agent summary

Variant constructor order is declaration-order numeric tags on both hosts.

## Files changed

### Host compare (declaration-order tags)
- `host/src/interp/ctor-tags.ts` — new: builtin tag table + user registration (`user-ctor-tag-base = 1000`) + `ctorTag`
- `host/src/interp/eval.ts` — register ctors on `variant` / `defrec` in declaration order
- `host/src/interp/derive.ts` — variant branch uses `ctorTag` (Cons/Nil list path unchanged)

### Native derived compare (same order)
- `src/derive/derive.mnd` — `compare_T` cross-ctor arms use declaration index instead of `_ -> 1`

### Spec / decisions
- `docs/menard-spec.md` §2.12 — define “constructor tag” as declaration-order numeric tags
- `docs/decisions.md` — 2026-11-04 entry choosing declaration order; reject alphabetical

### Tests / corpus
- `tests/phase2/variant-order.test.ts` — hardcoded expects (`Z < A`, `Ok < Err`, nested, corpus stdout)
- `tests/corpus/variant-order.mnd` — compare, `List.sort`, Map set/lookup/replace/keys, nested, Maybe/Result
- `tests/corpus/map-keys.mnd` — reverse-alpha `Color` (`Z | A | B | C`); drop alphabetical dodge

### Unchanged (confirmed)
- `runtime/src/equal.c`, `runtime/src/map.c`, `src/emit/lower.mnd` — already declaration-order tags

## Acceptance criteria

- **AC1:** Spec §2.12 + dated decision; host `ctorTag`; native `mn_compare` tags unchanged; derived `compare_T` fixed to declaration index — covered by `variant-order.test.ts` (`Ok`/`Err`, registered `Z`/`A`).
- **AC2:** Reverse-alpha nullary + payload in `variant-order.mnd` and unit tests.
- **AC3:** Corpus exercises compare / `List.sort` / Map insert-lookup-replace-keys; oracle interp ↔ stage0 agrees (`oracle.test.ts`).
- **AC4:** Nested `Outer`/`Inner` plus `Maybe`/`Result` with fixed expects (`Ok < Err` by tag).
- **AC5:** `map-keys.mnd` Color dodge replaced with `Z | A | B | C` and `Z` in keys/compare.

## Evidence run
- `cd host && bun test ../tests/phase2/variant-order.test.ts` — pass
- `cd host && bun test --timeout 120000 ../tests/corpus/oracle.test.ts` — pass

## Could not do
- Full `make test` / `make check-fixed-point` / stage1 oracle — driver-owned (per instructions).
- Did not commit, stage, push, or open a PR.
