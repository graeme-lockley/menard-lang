I'll fix the CONC-05 review gaps: wait-cell sync in the fixture, pending hooks through `finish-actor` on serve paths, and docs that match the private API. Reading the TDD skill and current actor/fixture code first.Looking for wait-cell sync patterns and how custom spawn bodies should register pending hooks.Implementing the serve-loop `finish-actor` fix and rewriting the fixture to use wait-cell sync like `defer/basic.mnd`.CONC-05 review gaps are closed. Summary:

### Changes

**`stdlib/actor.mnd`**
- `serve-loop` / `serve-state-loop`: `Err(ActorDead)` now goes through `finish-actor` (runs pending hooks, idempotent close) instead of `()`.

**`tests/actor/call-death.mnd`**
- Sync is `Sched.wait-new` / `notify` / `wait` (same notify-then-park pattern as `tests/defer/basic.mnd`).
- Removed `yield-n(8)` and ready-ref spinning.
- Caller-cancel cases: notify readiness, then enter `call`; after `Sched.wait(ready)` the caller is parked on `receive(reply)` before cancel.

**`docs/stdlib.md`**
- Dropped the “register a close hook on the Pid” advice (those helpers are private).
- Documented that `call`/`serve*` own the hooks; custom `spawn` that neither replies nor exits can still hang a caller.

**Docs already in the tree** (`decisions.md`, `e-actors.md`, `backlog.md` CONC-05 → done) stay aligned with the behaviour above.

### How each review gap is satisfied

| Gap | Fix |
| --- | --- |
| Fixture used Ref + `yield-n(8)`, not wait cells | Wait-cell sync throughout `call-death.mnd` |
| `serve*` `ActorDead` skipped `finish-actor` | Both loops call `finish-actor(..., false)` |
| Docs pointed at private `register-pending` | Reworded to public `call`/`serve*` + honest custom-spawn note |
| Backlog `done` while wait-cell AC unmet | Wait-cell criterion now met; `done` is valid |
| Caller-cancel raced on `yield-n` | Notify-then-`call` proves park on `receive(reply)` before cancel |

### Evidence

- Interpreter + native + `MENARD_GC_STRESS=1`/`MENARD_HEAP_VERIFY=1` for `call-death.mnd` — green
- `make typecheck`, `make test`, `make check-fixed-point`, `make backlog-check`, `./mn test stdlib/actor.mnd` — green
- Working tree left dirty (no commit)`make typecheck` and `make check-fixed-point` both finished successfully (`bc0 == bc1`, corpus oracle green). That was already part of the CONC-05 verification — nothing else to do on that front.
