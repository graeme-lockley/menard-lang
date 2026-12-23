# TOOL-03 — Machine-readable diagnostics

## Scope

| File | Change |
| --- | --- |
| [`host/src/diagnostic/diagnostic.ts`](host/src/diagnostic/diagnostic.ts) | Add `help?: string` to `Diagnostic`. |
| [`host/src/diagnostic/json.ts`](host/src/diagnostic/json.ts) (new) | Serialize diagnostics + panics to the wire schema (`version`, spans with line/column). |
| [`host/src/diagnostic/format.ts`](host/src/diagnostic/format.ts) | When `help` is set, append `help: …` after the caret block (LANG-09 text shape); leave header/snippet/`= note:` unchanged. |
| [`host/src/diagnostic/index.ts`](host/src/diagnostic/index.ts) | Re-export JSON helpers. |
| [`host/src/type/check.ts`](host/src/type/check.ts) | Move nullary hint from `notes` into `help`; set `help` on orderable, closure-arity, and unbound-constructor sites. |
| [`host/src/cli/args.ts`](host/src/cli/args.ts), [`host/src/cli/menard.ts`](host/src/cli/menard.ts) | Parse `--json`; check → stdout JSON; run compile errors → stdout JSON; panic → stderr JSON; no human text interleaved. |
| [`src/type/check.mnd`](src/type/check.mnd) | Extend `TypeError` with optional `help: Str` (or `Maybe Str`); mirror host help strings at the same emit sites (nullary, orderable, arity, unbound ctor). |
| [`src/desugar/desugar.mnd`](src/desugar/desugar.mnd) / [`src/desugar/rest.mnd`](src/desugar/rest.mnd) | Carry optional `help` through if any actionable desugar codes get one; otherwise leave empty. |
| [`src/diag/report.mnd`](src/diag/report.mnd) | Optional `help:` in text; `report-diagnostics-json` via `std/json` encode to **stdout**; suppress color in JSON path. |
| [`src/mn.mnd`](src/mn.mnd), [`src/cache/sep.mnd`](src/cache/sep.mnd) | `Flag("--json", false)`; check/build/run/test compile failures emit JSON; under `--json` suppress progress lines; before exec on `run --json`, set `MENARD_JSON_DIAG=1`. |
| [`runtime/src/panic.c`](runtime/src/panic.c) | If `MENARD_JSON_DIAG` is set, write one JSON panic object to fd 2 (message, path, line as span proxy, frames); else keep today’s text. Stdout untouched. |
| [`tests/unit/diagnostic/json.test.ts`](tests/unit/diagnostic/json.test.ts) (new) | AC5 coverage. |
| [`docs/diagnostics.md`](docs/diagnostics.md) (new) | Schema version, field list, compile + panic examples. |
| [`docs/errors.md`](docs/errors.md) (new) | Every emitted `E_*` (no `W_*` yet) with one sample JSON object; DOC-05 later expands meaning/fix/spec links. |
| [`docs/guide.md`](docs/guide.md), [`AGENTS.md`](AGENTS.md) (new stub) | Document `mn check --json` / panic JSON; note LSP (TOOL-04) consumes this model. |
| Existing format/nullary tests | Update only where nullary moves from `= note: help:…` to `help:…`. |

**Wire schema (chosen):**

```json
{ "version": 1, "diagnostics": [
  { "code": "E_PARSE_UNCLOSED", "severity": "error", "message": "…",
    "help": "…", "path": "a.mnd",
    "span": { "start": 0, "end": 1, "line": 1, "column": 1 } }
]}
```

- Success: `{ "version": 1, "diagnostics": [] }` on stdout, exit 0.
- Panic (stderr): `{ "kind": "panic", "message": "…", "path": "…", "span": { "start", "end", "line", "column" }, "frames": [...] }` — no JS/`MENARD_STACK` traces for user panics.
- `help` omitted when absent (not `null`).

**Help (AC4) for codes that already exist and are actionable:** `E_TYPE_NULLARY_CALL`, `E_TYPE_ORDERABLE`, function/closure `E_TYPE_ARITY`, unbound constructor `E_TYPE_UNBOUND` (`unknown constructor`). Operator-spacing and `?` return codes stay LANG-09 / related items; the `help` field and text line are ready for them.

**AC7:** Diagnostics with no `help` keep byte-identical text. Only codes that gain `help` append a trailing `help: …` line; update those goldens.

## Acceptance criteria → evidence

| AC | Change | Evidence (file:test) | Command |
| --- | --- | --- | --- |
| AC1 | `mn check --json` / host check: one versioned JSON object on stdout; no human text on stdout | `tests/unit/diagnostic/json.test.ts`: field shape + multi-error + parse error | `bun test tests/unit/diagnostic/json.test.ts` |
| AC2 | Same schema for build/run compile errors; panic JSON on stderr; program stdout unchanged | `tests/unit/diagnostic/json.test.ts`: panic object + stdout isolation | `bun test tests/unit/diagnostic/json.test.ts` |
| AC3 | New `docs/diagnostics.md` (version + examples); `docs/errors.md` lists each code + sample object | Files exist; catalogue codes match emitters scanned in the same test file or a small assertion | `bun test tests/unit/diagnostic/json.test.ts` |
| AC4 | `help` on actionable emits; printed in JSON and as `help:` in text | `tests/unit/diagnostic/json.test.ts`: help in JSON; `tests/unit/diagnostic/format.test.ts`: help line in text for nullary | `bun test tests/unit/diagnostic/` |
| AC5 | Unit file covers every field, multi-error, parse error, panic; no stack trace on user errors | `tests/unit/diagnostic/json.test.ts` (dedicated cases) | `bun test tests/unit/diagnostic/json.test.ts` |
| AC6 | Guide + `AGENTS.md` document JSON mode; schema is what TOOL-04 will publish | Docs mention `--json` and shared model | `rg -n "check --json|diagnostics" AGENTS.md docs/guide.md docs/diagnostics.md` |
| AC7 | Default `mn check` text unchanged when `help` absent | Existing negative/format tests still pass | `bun test tests/negative/diagnostics.test.ts tests/unit/diagnostic/format.test.ts` |

## Steps

1. Extend host `Diagnostic` with `help?`; add `json.ts` serializers; teach `formatDiagnostic` to emit `help:` only when set; migrate nullary note → `help`; add help at orderable / arity / unbound-ctor sites.
2. Wire host CLI `--json` (check stdout; run: compile diags stdout, panic stderr).
3. Mirror help on Menard `TypeError` emit sites; extend `report.mnd` text + JSON reporter; add `--json` to `mn-flags` and check/build/run/test / sep report paths; suppress progress under `--json`.
4. Native panic: honor `MENARD_JSON_DIAG` in `panic.c`; `mn run --json` sets it before exec.
5. Write `tests/unit/diagnostic/json.test.ts`; adjust format/nullary expectations.
6. Add `docs/diagnostics.md`, `docs/errors.md`, guide + `AGENTS.md` JSON notes.

## Agreement and regression

- Same codes, messages, and `help` strings from host typer and `src/type/check.mnd` for the actionable sites; JSON field names and span shape identical on both CLIs.
- Regression that would have caught “agents parse caret text”: `json.test.ts` asserts structured `span.line`/`column` and rejects interleaved non-JSON on stdout for `--json` check.
- Do not run the full suite here; the driver owns the gate. Targeted commands above only.

## Out of scope

- TOOL-04 `mn lsp` implementation (consume this schema later).
- LANG-09 operator-spacing / new codes; `E_TYPE_QUESTION_RETURN` help until that item lands.
- Full DOC-05 catalogue (meaning, fix, spec links, source-scan CI) — this item only needs codes + sample JSON objects.
- DOC-03’s full `AGENTS.md` (traps, checklist); this item only creates a minimal file with JSON-mode docs.
- Inventing `W_*` warnings.
