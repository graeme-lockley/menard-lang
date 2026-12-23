# TOOL-02 — agent summary (gate-2 fix)

## What failed

`make ci` stopped at `fmt-check`: `src/mn.mnd` still used `cond` / an extra blank line in the TOOL-02 helpers. The unit suite had already passed (593 pass); only formatting drifted.

## Fix

Ran `bun run host/src/cli/menard.ts fmt src/mn.mnd` so the version/toolchain helpers match canonical style (`cond` → chained `if`, blank line removed). No behaviour or test changes.

## How the failing check is satisfied

| Check | Status |
| --- | --- |
| `make fmt-check` | exit 0 |
| `cd host && bun test ../tests/unit/cli/version.test.ts ../tests/unit/cli/help.test.ts` | 12 pass |

## AC status (unchanged from prior implement)

| AC | Status | Evidence |
| --- | --- | --- |
| AC1 | met | `--version` shape + project line; exit 0 |
| AC2 | met | toolchain labels; exit 0 |
| AC3 | met | `help.test.ts`; help names new flags |
| AC4 | met | single `VERSION`; `MENARD_VERSION` from it |
| AC5 | met | README, guide `## mn`, spec §3.4/§6 |
| AC6 | met | `version.test.ts` shape + exits |
| AC7 | met | host + native same shape |

## Did not

- Commit, stage, push, or open a PR
- Run full suite / `make ci` / fixed-point (driver owns the gate)
