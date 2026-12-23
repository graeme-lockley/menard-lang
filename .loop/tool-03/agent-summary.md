# TOOL-03 — fix pass (gate failure)

Previous implementation of machine-readable diagnostics was complete; `make ci`
failed only on `Build F http > native: HTTP hygiene` (exit 1, no panic). Did
not commit (driver owns the git boundary).

## Root cause

AC4 made unknown pattern constructors emit `E_TYPE_UNBOUND` (Menard previously
silently ignored a missing ctor; host now mirrors that). That correctly rejects
bare `Timeout` under `import std/http as Http` — constructors arrive as
`Http.Timeout` (same as `tests/http/unsupported.mnd`'s `Http.Unsupported`).
`tests/http/hygiene.mnd` still used `Http.NetErr(Timeout)`, so the fixture no
longer typechecked and the native build returned status 1.

## Fix

Qualify both pattern sites (and the nearby comment) to `Http.NetErr(Http.Timeout)`.
No typer/JSON rollback: the unbound-constructor diagnostic stays.

## Gate failure → satisfied

| Failing check | Cause | Fix |
| --- | --- | --- |
| `Build F http > native: HTTP hygiene` | build failed on unbound `Timeout` | `Http.Timeout` in `tests/http/hygiene.mnd` |

## Acceptance criteria

Unchanged from the prior pass; all still met (AC1–AC7). This change only
unblocks CI by aligning the fixture with aliased-import constructor rules.

## Targeted checks run

```bash
bun test tests/http/http.test.ts tests/unit/diagnostic/json.test.ts tests/unit/diagnostic/format.test.ts
```

All green (including hygiene). Full suite / fixed-point left to the driver.
