# Tooling

Commands provided by `./mn` (native) and `bun run host/src/cli/menard.ts`
(host).

| Command | Role |
| --- | --- |
| `mn check` | Typecheck a `.mnd` file (`--json` for machine-readable diagnostics) |
| `mn emit` | Emit LLVM bitcode |
| `mn build` | Compile to a native binary |
| `mn run` | Compile and run |
| `mn test` | Run `@test` lines / `*.test.mnd` suites |
| `mn inter` | Reference interpreter on the TypeScript host |
| `mn fmt` | Format `.mnd` files (see [formatting.md](formatting.md)) |

## `mn fmt`

```bash
mn fmt path/to/file.mnd…           # rewrite in place
mn fmt --check path/to/file.mnd…   # unified diff on stderr; exit 1 if dirty
mn fmt --stdin                     # format stdin → stdout
make fmt-check                     # CI target over src/, stdlib/, examples/, tests/
```

Canonical style: [formatting.md](formatting.md). The host CLI
(`menard fmt`) accepts the same flags.

## Standard-library stability tiers

```bash
make stability-lint                 # tier headers, docs/spec sync, internal imports
bun run tools/stability-lint.ts     # same check without make
```

Every `stdlib/*.mnd` module except colocated `*.test.mnd` files declares one
tier in its header, and `tools/stability-lint.ts` embeds the single tier map
that those headers, [`stdlib.md`](stdlib.md#stability-tiers) and specification
§2.8.3 must agree with:

- `@stable` — the signature and behaviour are promised.
- `@experimental` — the surface may change; `std/net` (including TLS), `std/http`
  and `std/rest` are additionally native-only, returning `Err(Unsupported)`
  from result operations under `mn inter`. `std/supervisor` is experimental but
  not native-only.
- `@internal` — no promise; `std/sched` is not for user code. Only `stdlib/`,
  `src/` and `tests/` may import it; any other `.mnd` file is refused by the
  lint.

The lint fails on a missing, duplicate or mismatched tier marker, a missing or
wrong `@module` header, drift in the docs or spec tables, or a user-code
`@internal` import. `make test` and the CI host job run it automatically.


## `mn eval` and `mn repl`

`mn eval <file.mnd> <expr>` loads a module context through the Menard
front end, then evaluates one expression in that context. `mn repl [<file.mnd>]`
opens the interactive prompt and supports `:help`, `:type`, `:load`, `:history`
and `:quit`, multiline continuation, and persistent history through
`MENARD_HISTORY`.

The evaluator covers the core expression and declaration forms. Operations
outside that model are reported as `E_REPL_UNSUPPORTED` rather than failing
silently. The unsupported categories are:

- `filesystem/io`
- `process`
- `network/tls`
- `concurrency`
- `ffi/extern`
- `system/env/exit`

## Diagnostics

Prefer `mn check --json` for structured errors — see [diagnostics.md](diagnostics.md)
and [AGENTS.md](../AGENTS.md).
