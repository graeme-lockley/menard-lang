# LANG-18 — Variant constructor order must agree across hosts

## Scope

- [`host/src/interp/ctor-tags.ts`](host/src/interp/ctor-tags.ts) (new) — builtin ctor → tag table matching [`src/emit/lower.mnd`](src/emit/lower.mnd) `builtin-ctor-tag-of` (Nil=0 … Err=5, IoError/Spawn…); sequential user-ctor registration from `user-ctor-tag-base = 1000`; `ctorTag(name)` lookup.
- [`host/src/interp/eval.ts`](host/src/interp/eval.ts) — on `variant` (and `defrec` record ctor name, for tag-table parity with lower), register each ctor in declaration order via the new module (skip names that already have a builtin tag).
- [`host/src/interp/derive.ts`](host/src/interp/derive.ts) — replace `a.ctor < bb.ctor` (~line 230) with numeric `ctorTag` order; keep the Cons/Nil list special-case (lists stay lexicographic-then-length per §2.12, not tag order).
- [`runtime/src/equal.c`](runtime/src/equal.c) / [`runtime/src/map.c`](runtime/src/map.c) / [`src/emit/lower.mnd`](src/emit/lower.mnd) — **no semantic change** (already declaration-order tags); confirm only.
- [`docs/menard-spec.md`](docs/menard-spec.md) §2.12 — clarify that “constructor tag” means the numeric tag assigned in **declaration order** (builtins fixed as in the runtime table); same rule for user variants, `Maybe`, and `Result`.
- [`docs/decisions.md`](docs/decisions.md) — dated entry: choose declaration order; reject alphabetical (unstable under rename-for-style; would force native retag).
- [`tests/corpus/map-keys.mnd`](tests/corpus/map-keys.mnd) — replace the `A | B | C` dodge with a reverse-alpha declaration (e.g. `Z | A | B(Int) | C(Int, Int)`), include `Z` in insert/lookup/keys/`compare`, drop the “names sort alphabetically” comment.
- [`tests/corpus/variant-order.mnd`](tests/corpus/variant-order.mnd) (new) — reverse-order user type (nullary + payload); `compare`; `List.sort`; Map set / lookup / replacement / `Map.keys`; nested variants; `Maybe` / `Result` cases.
- [`tests/phase2/variant-order.test.ts`](tests/phase2/variant-order.test.ts) (new) — host unit tests with **hardcoded** expected signs (LANG-03/`float-order.test.ts` pattern) so agreement alone cannot preserve a shared wrong answer.

**Chosen order:** declaration order (= native shape tags). Host is the defect; native stays.

## Acceptance criteria → evidence

| AC | Change | Evidence (file:test) | Command |
| --- | --- | --- | --- |
| AC1 | Spec §2.12 + dated decision; host uses `ctorTag`; native unchanged | `docs/menard-spec.md` §2.12; `docs/decisions.md` (new dated entry); `tests/phase2/variant-order.test.ts` (`compareValue` Ok/Err and registered `Z`/`A`) | `cd host && bun test ../tests/phase2/variant-order.test.ts` |
| AC2 | Corpus + unit coverage for reverse-alpha nullary and payload ctors | `tests/corpus/variant-order.mnd`; `tests/phase2/variant-order.test.ts` | `cd host && bun test ../tests/phase2/variant-order.test.ts` |
| AC3 | Same program exercises `compare`, `List.sort`, Map insert/lookup/replace/`keys`; hermetic oracle agrees interp ↔ stage0 (stage1 when `MENARD_STAGE1` set) | `tests/corpus/variant-order.mnd` via `tests/corpus/oracle.test.ts` | `cd host && bun test --timeout 120000 ../tests/corpus/oracle.test.ts` |
| AC4 | Nested variants + `Maybe`/`Result` with fixed expects (esp. `Ok < Err` by tag, which alphabetical inverts) | `tests/phase2/variant-order.test.ts` (`Result`/`Maybe`/`nested`); corpus prints those cases | `cd host && bun test ../tests/phase2/variant-order.test.ts` |
| AC5 | `map-keys.mnd` Color dodge removed; reverse-order keys/compare present | `tests/corpus/map-keys.mnd` (reversed `Color` + `Z` in Map/`compare`) | `cd host && bun test --timeout 120000 ../tests/corpus/oracle.test.ts` |

## Steps

1. Add `ctor-tags.ts` with builtin table + user registration API; wire registration into `eval.ts` variant/`defrec` definition walks (declaration order, skip builtins).
2. Change `derive.ts` variant branch to compare by `ctorTag`; leave Cons/Nil list path intact.
3. Add `tests/phase2/variant-order.test.ts`: register `Z` then `A`/`B`; `expect(compareValue(Z, A)).toBe(-1)`; `Ok`/`Err` → `-1`; nested payload cases; alphabetical would fail these expects.
4. Add `tests/corpus/variant-order.mnd` covering compare, `List.sort`, Map set/get/replace/keys, nested + Maybe/Result (hermetic `main`, println like `map-keys.mnd` / `float-order.mnd`).
5. Rewrite `Color` in `map-keys.mnd` to reverse-alpha declaration and exercise `Z` in keys/compare; remove the dodge comment.
6. Document declaration-order tags in §2.12 and add the dated `docs/decisions.md` entry.
7. Run the evidence commands above; fix any host registration/order mismatches until unit tests and oracle agree.

## Agreement and regression

- **Agreement:** hermetic oracle (`tests/corpus/oracle.test.ts`) compares interpreter stdout/exit to stage0-linked native for `variant-order.mnd` and updated `map-keys.mnd`. Stage1 bitcode + native is the same oracle under `MENARD_STAGE1` (as in `make check-fixed-point`); the driver owns that gate.
- **Regression that would have caught the bug:** unit test `compareValue(Z, A) === -1` after declaring `Z` before `A`, plus `compareValue(Ok(_), Err(_)) === -1`, and Map.keys order `[Z, …]` in corpus — the old host name-order path fails all three.

## Out of scope

- Retagging native / choosing alphabetical order.
- OTH-03 full corpus build beyond the reverse-order case this item supplies.
- Changing list order rules (Cons/Nil remain lexicographic-then-length).
- Full `make test` / `make check-fixed-point` (driver-owned).
