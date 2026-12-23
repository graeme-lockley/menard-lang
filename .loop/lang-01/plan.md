# LANG-01 — Constructor-call `show`

## Scope

| File | Change |
| --- | --- |
| [`src/type/check.mnd`](src/type/check.mnd) | `print-ctor-body` / `print-payloads`: Lisp `(Name a b)` → `Name(a, b)` with `", "` separators. Keep `print-format` / `print-names` dedupe by `type-show`. Nested fields already recurse via `print-format` (not `mn_show`). |
| [`host/src/interp/derive.ts`](host/src/interp/derive.ts) | `showValue` variant/record arms → same call syntax; lists/maps/tuples already match. |
| [`src/derive/derive.mnd`](src/derive/derive.mnd) | `show-of-ctor` / `join-shown` → same call syntax (keeps dump/`show_*` consistent). Field payloads stay on builtin `show` only for scalars that `is-print-formattable` leaves alone; composites are emitted by the typer path. |
| [`src/derive/plan.mnd`](src/derive/plan.mnd) | Classify brackets as `(List T)`, ctor apps as `(Maybe T)` / `(Result …)` / Map / products with `type-show`-shaped names; record those instantiations in `describe-derives`. |
| [`runtime/src/str.c`](runtime/src/str.c) | Leave `mn_show` as scalar/`#<obj>` fallback; composites must not reach it (typer rewrite). No new composite formatting in C. |
| [`src/emit/lower.mnd`](src/emit/lower.mnd) | No format change expected (`show` / `show-char` / `print-text` stay externs). |
| Tests | Expand [`tests/corpus/show.mnd`](tests/corpus/show.mnd); update Lisp expected strings; add `show` section + round-trip test. |
| Docs | Spec §2.12–2.14, guide, stdlib, decisions ADR, migration entry. |

**Already done (do not re-solve):** LANG-07 bare nullaries; LANG-02 float; LANG-10 char; list/map/tuple printers; product `println` via `TProduct` in `print-format-body`; type-directed `__print-value*` for composites (`is-print-formattable`).

**Canonical spelling (normative):**

- nullary: `None`, `Red`, `Empty`
- payload / record: `Some(1)`, `Point(1, 2)`, `Rgb(1, 2, 3)`
- list / map / tuple: `[1, 2, 3]`, `{"a" => 1}`, `(1, "a", true)`

## Acceptance criteria → evidence

| AC | Change | Evidence (file:test) | Command |
| --- | --- | --- | --- |
| AC1 | Call-syntax in typer + host; expand corpus cases (`None`, `Ok`/`Err`, `Point`, `[]`/`{}`, nested, `Empty`) | `tests/corpus/show.mnd` via oracle agreement | `bun test tests/corpus/oracle.test.ts` |
| AC2 | Composites stay on `__print-value*`, never `#<obj>` | same corpus lines for list/Maybe/Result/tuple/Map | `bun test tests/corpus/oracle.test.ts` |
| AC3 | Nested built-in via `print-format` on fields | corpus `show(Box([1, 2]))`; print-values `Box([true, false])` | `bun test tests/corpus/oracle.test.ts` / `bun test tests/phase2/print-values.test.ts` |
| AC4 | New host round-trip: `read(showValue(v))` then `equalValue` for nullary, payload, record, list, map, tuple, nested | `tests/phase2/show-roundtrip.test.ts` (new; mirror float-text pattern) | `bun test tests/phase2/show-roundtrip.test.ts` |
| AC5 | Shared text; product `println` already typed | print-values expected `Some(…)` / products; corpus `println((1, 2))` | `bun test tests/phase2/print-values.test.ts` |
| AC6 | Keep `E_TYPE_SHOWABLE` for Ref/SB/Fn both hosts | extend `tests/unit/type/typecheck.test.ts` (SB + Fn); host already rejects in `isShowable` | `bun test tests/unit/type/typecheck.test.ts` |
| AC7 | Plan lists instantiations; emitter dedupes via `print-names` | `src/derive/plan.test.mnd` + fixture(s) for `(List Int)` / `(Maybe Int)` / Map / product; `print-format` unchanged | `./mn test src/derive` / `bun test tests/phase2/derive.test.ts` |
| AC8 | Corpus covers AC1 cases; print-values gains explicit `show(...)` lines | `tests/corpus/show.mnd`; `tests/phase2/fixtures/print-values.mnd` + test | oracle + `bun test tests/phase2/print-values.test.ts` |
| AC9 | Rewrite §2.13 table + round-trip; §2.12 built-ins derived; §2.14 `#<obj>` invisible to gate | `docs/menard-spec.md` | doc review in PR |
| AC10 | Guide + stdlib + decisions ADR (canonical-text + flag-day / OTH-10) | `docs/guide.md`, `docs/stdlib.md`, `docs/decisions.md` | doc review in PR |
| AC11 | Documented migration (flag-day); hand-update in-repo Lisp expectations; TOOL-12 `show-text` deferred to Phase 4 | `docs/migration.md` LANG-01 section; updated phase2/oracle/variant-order strings | `bun test tests/phase2/print-values.test.ts` / `bun test tests/phase2/oracle.test.ts` / `bun test tests/phase2/variant-order.test.ts` |
| AC12 | Fixed-point green; note show not in compiler artifact | Makefile gate | `make check-fixed-point` |

## Steps

1. **Format core (typer):** Change `print-ctor-body` / `print-payloads` in [`src/type/check.mnd`](src/type/check.mnd) to emit `Name(` + comma-separated type-directed fields + `)`. Nullary arm stays bare.
2. **Format core (host):** Same in [`host/src/interp/derive.ts`](host/src/interp/derive.ts) variant/record cases.
3. **Derive bodies:** Mirror call syntax in [`src/derive/derive.mnd`](src/derive/derive.mnd) `show-of-ctor` / `join-shown`.
4. **Plan instantiations:** Extend [`src/derive/plan.mnd`](src/derive/plan.mnd) classification + fixtures/`plan.test.mnd` so `describe-derives` reports `(List Int)`, `(Maybe Int)`, `(Map …)`, products; keep `print-names` as the emitter dedupe.
5. **Golden updates:** Replace Lisp expectations in [`tests/phase2/print-values.test.ts`](tests/phase2/print-values.test.ts), fixture (add `show` section), [`tests/phase2/oracle.test.ts`](tests/phase2/oracle.test.ts) (`examples/derive-show.mnd`), [`tests/phase2/variant-order.test.ts`](tests/phase2/variant-order.test.ts).
6. **Corpus:** Expand [`tests/corpus/show.mnd`](tests/corpus/show.mnd) to every AC1 value (incl. `Empty` as empty-variant stand-in; `()` already covered elsewhere if needed).
7. **Round-trip test:** Add `tests/phase2/show-roundtrip.test.ts` using host `showValue` + `read` + `equalValue`.
8. **Non-showable:** Add StringBuffer/Fn `show` reject cases alongside existing Ref test.
9. **Docs:** Spec §2.12–2.14, guide sections named in AC10, stdlib pointer, decisions ADR, `docs/migration.md` LANG-01 entry (Was `(Some 1)` → Is `Some(1)`; TOOL-12/OTH-10 lag note, same shape as LANG-07).
10. **Verify:** Targeted commands in the evidence table; driver owns full suite / fixed-point.

## Agreement and regression

- **Agreement:** Corpus oracle compares interpreter stdout to stage0-linked native (and stage1 under `MENARD_STAGE1`). print-values compares interpreter vs stage0 build on one expected string.
- **Regression that would have caught `#<obj>` / Lisp mismatch:** `tests/corpus/show.mnd` + print-values `show` section + show-roundtrip. Gate alone does not prove show (AC12).

## Out of scope

- TOOL-12 `mn fix --rule show-text` implementation and OTH-10 edition machinery (Phase 4; migration.md is the interim).
- Expanding `mn_show` in C to format composites.
- Changing `dump` / §2.16 debug printer contract beyond matching call syntax where dump reuses show clauses.
- LANG-02 / LANG-07 / LANG-10 scalar work (done).
