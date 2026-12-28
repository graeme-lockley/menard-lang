# Diagnostics

Menard diagnostics are a single model shared by the host CLI
(`bun run host/src/cli/menard.ts`), the native `mn` driver, and (TOOL-04) the
language server. Text form is for humans; `--json` is for editors, agents, and
CI.

## Text form

```
path:line:col: error[CODE]: message
  |
N |   source line
  |      ^^^^
help: optional fix hint
  = note: optional note
```

Column is a 1-based byte offset on the line. Color is applied only when
stderr is a terminal and `NO_COLOR` is unset. Diagnostics with no `help` keep
the header, snippet, and notes only (byte-compatible with earlier fixtures).

## JSON form (`--json`)

`mn check --json`, `mn build --json`, `mn test --json` (compile failures), and
the compile phase of `mn run --json` write **one JSON object** to **stdout**.
No human diagnostic text is mixed in. A successful check writes an empty list:

```json
{ "version": 1, "diagnostics": [] }
```

### Schema version 1

| Field | Type | Notes |
| --- | --- | --- |
| `version` | number | Currently `1`. |
| `diagnostics` | array | Zero or more diagnostic objects. |

Each diagnostic:

| Field | Type | Notes |
| --- | --- | --- |
| `code` | string | Stable id, e.g. `E_PARSE_UNCLOSED`. |
| `severity` | `"error"` \| `"warning"` | |
| `message` | string | One line; no paths or addresses. |
| `help` | string | Optional. Omitted when absent (never `null`). |
| `path` | string | File path shown to the user. |
| `span` | object | `{ start, end, line, column }` — byte offsets and 1-based line/column. |

Example (compile error):

```json
{
  "version": 1,
  "diagnostics": [
    {
      "code": "E_TYPE_NULLARY_CALL",
      "severity": "error",
      "message": "nullary constructor None cannot be called",
      "help": "remove the parentheses; None is a value",
      "path": "a.mnd",
      "span": { "start": 0, "end": 6, "line": 1, "column": 1 }
    }
  ]
}
```

### Test results (`mn test --json`)

When `mn test` compiles and runs cases, `--json` writes **one JSON object per
test per line** (JSON Lines) to stdout instead of the single diagnostics
object: `name`, `path`, `status` (`passed`, `failed`, or `skipped`), `ms`,
`message`, `seed`, and `index`. A skipped case carries `native only` (or
`native only marker` for a bare `@test-native`) or `listed` under `--list`. A
compile failure happens before any case runs and keeps the single schema-v1
`{ "version": 1, "diagnostics": [ ... ] }` object above; the per-test lines
never mix with a compile diagnostic object. Assertion failures still emit
`E_TEST` / `E_TEST_TIMEOUT` diagnostics on stderr in text mode, while `--json`
keeps stderr empty and records the message in the case object.

### Runtime panic (`mn run --json`)

A runtime panic is **not** wrapped into the program's stdout. It is one JSON
object on **stderr**:

```json
{
  "kind": "panic",
  "message": "boom",
  "path": "a.mnd",
  "span": { "start": 0, "end": 12, "line": 1, "column": 1 },
  "frames": [
    { "path": "a.mnd", "span": { "start": 0, "end": 12, "line": 1, "column": 1 } }
  ]
}
```

Native panics honor `MENARD_JSON_DIAG=1` (set by `mn run --json` before exec).
User panics never include a JavaScript / `MENARD_STACK` interpreter dump.

## Codes and samples

Every emitted `E_*` / `W_*` code — severity, meaning, example, fix, `help:`,
sample JSON, and a spec link — lives in [errors.md](errors.md), grouped by
phase. Actionable codes carry `help` in both text and JSON. Scope codes that
are not emitted yet (`E_OPERATOR_SPACING`, `E_TYPE_LOCAL_POLY`,
`E_UNSUPPORTED`, `W_PATTERN_*`) are documented under
[errors.md § Reserved](errors.md#reserved) with the same fields as live
entries (under `####`, so they stay out of the emitted-set sync test) and
gain `###` catalogue sections when their owning items land emit sites.

## LSP

TOOL-04 (`mn lsp`) publishes the same diagnostic model — same `code`,
`message`, `help`, and `span` — via `textDocument/publishDiagnostics`.
