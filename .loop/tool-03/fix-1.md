# TOOL-03 — fix pass (review gaps)

Closed the independent-review gaps on machine-readable diagnostics. Did not
commit (driver owns the git boundary). Rebuilt `./mn` via `make mn` so native
paths pick up `src/` and `runtime/src/panic.c` changes.

## Review gaps → fixes

| Gap | Fix |
| --- | --- |
| AC2: no `./mn build --json` / native panic tests (host CLI only) | `tests/unit/diagnostic/json.test.ts` now drives `./mn check|build|run|test --json`; build asserts same schema + help; run uses `--clean` so the linked runtime is current |
| AC2: native panic `span.start`/`end` hardcoded to 0 | `runtime/src/panic.c` reads the source file and fills byte offsets for the panic line (still column 1); fallback stays 0 only if the path is unreadable |
| `mn test --json` never flushed; `report-span` buffered silently | `src/mn.mnd` flushes after `run-suite`; quiet under `--json`; `src/test/run.mnd` suppresses status/summary/plain lines so stdout stays pure JSON |
| AC4: Menard `bind-pattern-ctor-kind` ignored unknown ctors | Emits `E_TYPE_UNBOUND` / `unknown constructor` + help (mirrored on host bare unknown ctor patterns) |
| AC4: orderable / arity / unbound help never asserted | JSON + text tests assert the three help strings; native check asserts unbound-ctor help |
| AC4: operator-spacing / `?`-return help | Still LANG-09 (no codes yet); plan out-of-scope. `help` plumbing remains ready. Documented in `docs/diagnostics.md` |

## Acceptance criteria

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | met | Host + `./mn check --json`; pure stdout JSON |
| AC2 | met | `./mn build --json`; `./mn run --json` compile + native panic with non-zero spans; program stdout unchanged; `./mn test --json` flushes |
| AC3 | met (prior) | `docs/diagnostics.md`, `docs/errors.md` |
| AC4 | met for existing actionable codes | nullary, orderable, arity, unbound constructor in JSON + text; both typers; LANG-09 codes deferred |
| AC5 | met | `json.test.ts` fields / multi / parse / panic / no stack; plus native coverage |
| AC6 | met | `AGENTS.md`, `docs/guide.md`, `docs/diagnostics.md` mention check/build/test/run `--json` and LSP |
| AC7 | met | help only when set; format/negative fixtures unchanged for codes without help |

## Targeted checks run

```bash
make mn
bun test tests/unit/diagnostic/json.test.ts tests/unit/diagnostic/format.test.ts
bun test tests/negative/diagnostics.test.ts tests/unit/type/qualified-ctor.test.ts
```

All green. Full suite / fixed-point left to the driver.
