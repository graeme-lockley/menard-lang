## Item

- Item: CONC-05
- Closes: ##22
- Backlog row: updated in this PR

## What changed

I'll implement CONC-05 per the plan, starting by reading the contract and current actor code.Next I'll inspect sync patterns in the existing fixtures and the docs sections that need updates.Implementing Pid `pending` and `finish-actor` hook runner first, then verifying with the basic fixture.Updating `Pid` and `finish-actor` first (step 1).Writing the acceptance fixture and dual-host tests.Die-after-receive works; investigating cancel-path results next.Cancel pumps the actor before pending replies close, so the handler can reply first. Closing pending hooks before `Sched.cancel`, and fixing the fixture.All fixture lines are `1`. Adding dual-host tests next.All dual-host tests passed. Updating docs and backlog.Closing the actor mailbox before `Sched.cancel` let the task finish as `done`. Closing pending replies first, then cancelling, then closing the mailbox.CONC-05 is implemented. Interpreter and native (including `MENARD_GC_STRESS=1`) agree; working tree left dirty.

### Files changed

**Implementation**
- `stdlib/actor.mnd` — `Pid.pending` hooks; `finish-actor` / `run-pending`; `call` register/unregister/`drop-ask-for-reply`; `serve*` hook around handle; `cancel` = pending → soft-cancel → close/escalate

**Tests**
- `tests/actor/call-death.mnd` (new)
- `tests/actor/actor.test.ts` — interpreter, native, GC-stress

**Docs**
- `docs/stdlib.md` — `call` failure semantics (`ActorDead` vs `ActorCancelled` vs timeout; panic rule)
- `docs/design/builds/e-actors.md` — Lifecycle + decisions table
- `docs/decisions.md` — per-Pid pending hooks (rejects global registry)
- `docs/backlog.md` — CONC-05 → `done`

### Criteria → evidence

| Criterion | Satisfied by |
| --- | --- |
| Normal death mid-request → `Err(ActorDead)` promptly | `call` registers `close(reply)`; body return → `finish-actor`; fixture `die-after-receive`; dual-host + GC stress |
| Actor cancel mid-request → documented `ActorDead` | pending hooks before soft-cancel; serve + serve-state cases; docs state `ActorDead` |
| Caller cancel while waiting → `ActorCancelled`, Ask dropped, reply closed | `call` Err path: close, unregister, `drop-ask-for-reply`; fixture probes all three |
| `serve*` no reply leak; panic rule | register/unregister around handle; exit/cancel via `finish-actor`; panic process-fatal in docs only |
| Wait cells not sleep; hosts agree; GC stress | fixture uses ready refs + `yield`; `actor.test.ts` native + `MENARD_GC_STRESS=1`/`MENARD_HEAP_VERIFY=1` |
| Docs + backlog | `stdlib.md`, `e-actors.md`, `decisions.md`, backlog row done |

### Verified
- `bun test tests/actor/actor.test.ts` (11 pass, incl. native GC stress)
- `./mn test stdlib/actor.mnd` (22 doctests)
- `make typecheck`, `make test`, `make backlog-check`, `make check-fixed-point`

### Not done
- No commit / PR (per instructions)Those background gates all finished green: full `make test`, bitcode fixed point, and the actor dual-host suite (including GC stress). CONC-05 is ready for the driver to review/commit.

## Checks

- [x] `rm -rf ~/.menard && make`
- [x] `make ci`
- [x] `./mn test`
- [x] `make backlog-check`
- [x] Interpreter and native build agree on the new behaviour
- [x] No acceptance criterion is left unticked
- [x] `docs/backlog.md` is updated in this PR
- [x] Independent review pass: every acceptance criterion met (6 checked)

## Notes

Per-Pid pending reply-close hooks (no global registry) in stdlib/actor.mnd; prior review gaps (yield-n sync, serve ActorDead skipping finish-actor, docs pointing at private register-pending) are fixed. Fixture assertions print 1/0 flags and would hang or print -1/0 under the old behaviour. Pure Menard stdlib so interpreter and native share one path. This review session could not re-execute bun/shell (invocations rejected); verdict is from code and test inspection only.
