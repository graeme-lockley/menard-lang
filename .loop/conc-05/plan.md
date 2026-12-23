## Scope

| File | Change |
| --- | --- |
| `stdlib/actor.mnd` | Extend `Pid` with a per-actor `pending` hook list (`Ref (List (() -> Unit))`). `finish-actor` runs those hooks (close every registered reply mailbox) then `close(mb)` / escalate as today. `call` registers `close(reply)` on the target Pid before `cast`, unregisters after a successful reply; on wait failure it closes the reply, unregisters, and drops any still-queued `Ask` whose reply mailbox is this one. `serve-loop` / `serve-state-loop` register the reply on dequeue and unregister after `send`; cancel/dead paths go through `finish-actor` so in-flight replies cannot leak. No new public types; no global caller registry. |
| `tests/actor/call-death.mnd` (new) | Acceptance fixture: normal death mid-request → `ActorDead`; actor cancel mid-request → `ActorDead` (chosen and documented); caller cancel while waiting → `ActorCancelled`, actor queue empty, reply closed. Synchronise with wait cells / ready refs + `Task.yield` (CONC-01 style), not `sleep`. |
| `tests/actor/actor.test.ts` | Dual-host cases for the new fixture (interpreter + native); native under `MENARD_GC_STRESS=1` (+ heap verify, same pattern as close-many). |
| `docs/stdlib.md` | Actor section: exact `call` failure semantics (`ActorDead` vs `ActorCancelled` vs `ActorTimeout`). |
| `docs/design/builds/e-actors.md` | Lifecycle table: pending-reply close on exit/cancel; panic rule. |
| `docs/decisions.md` | Dated entry: per-Pid pending hooks (reject global registry / OTP-style link table). |
| `docs/backlog.md` | Mark CONC-05 done when the item lands (status only). |

No `src/`, runtime C, or interpreter task changes — behaviour is pure `std/actor` on existing wait cells / `close` / soft cancel.

---

## Acceptance criteria → evidence

| Criterion | Satisfying change | Proof |
| --- | --- | --- |
| Actor returns between `receive` and reply → `call` gets `Err(ActorDead)` promptly | `call` registers reply on Pid; body return → `finish-actor` closes pending replies | `tests/actor/call-death.mnd` case “die-after-receive”; asserted in `actor.test.ts` interpreter + native (must finish inside the existing test timeout, not hang) |
| Actor cancelled during a request → `Err(ActorCancelled)` or `Err(ActorDead)` (documented) | `Actor.cancel` → `finish-actor` closes pending; caller `receive(reply)` observes **`ActorDead`** (alive cleared + notify-all). Document that choice | Same fixture case “cancel-actor-mid-request”; `docs/stdlib.md` + `docs/decisions.md` state `ActorDead` |
| Caller cancelled while waiting → no Ask left in actor queue; reply mailbox closed | `call` on `Err` from `receive(reply)`: `close(reply)`, unregister hook, internal `drop-ask-for-reply` on `pid-mb` | Fixture case “cancel-caller-waiting”: result `ActorCancelled`; probe that a follow-up `receive` on the actor mb does not see the dropped Ask; `send` to the reply mb is `Err(ActorDead)` |
| `serve` / `serve-state` cannot leak reply on normal return / cancel; panic rule stated | Loops register/unregister around handle+reply; exit/cancel via `finish-actor`. Panic is process-fatal — no cleanup obligation (documented) | Fixture covers serve/serve-state death & cancel paths; panic rule only in docs (`stdlib.md` / `e-actors.md` / `decisions.md`) |
| Wait cells not sleep; native ≡ interpreter; `MENARD_GC_STRESS=1` | Fixture mirrors `close-many-waiters.mnd` sync | `bun test tests/actor/actor.test.ts`; native case with `MENARD_GC_STRESS=1` `MENARD_HEAP_VERIFY=1` |
| Docs: `call` failures; Lifecycle; mechanism in decisions | Edits listed in Scope | Read-through of those three docs; standing `make backlog-check` if backlog row updates |

---

## Steps

Each step leaves the tree buildable; verify before the next.

1. **Pid pending + `finish-actor`** — Add `pending` to `Pid`; every `Pid(...)` construction gets `ref([])`; `finish-actor` runs hooks then existing close/escalate; wire `spawn` / `spawn-in` / `cancel` / serve constructors.  
   Verify: `bun run host/src/cli/menard.ts run tests/actor/basic.mnd` (and existing actor interpreter tests still green).

2. **`call` register / unregister / cancel cleanup** — Register before cast; clear on `Ok` reply; on receive `Err`, close reply, unregister, drop matching queued `Ask` (mailbox front/back filter by reply identity — Refs compare by identity).  
   Verify: same basic fixture + a small red/green path once step 3’s die-after-receive case exists (or a temporary doctest). Prefer landing the fixture next so the hang is caught immediately.

3. **`serve*` pending around handle** — On `Ok(Ask)`, push `close(reply)`; after `send`, remove that hook; cancel/dead still `finish-actor`. Double-close with `call`’s hook is fine (`close` idempotent).  
   Verify: `tests/actor/basic.mnd` put/get/search still match `BASIC_EXPECTED`.

4. **Acceptance fixture + dual-host tests** — Add `call-death.mnd` + `actor.test.ts` cases (interpreter, native, GC stress).  
   Verify: `cd host && bun test ../tests/actor/actor.test.ts` (clang present for native).

5. **Docs + backlog** — `stdlib.md`, `e-actors.md` Lifecycle, `decisions.md` mechanism, backlog row → done.  
   Verify: `make backlog-check`.

6. **Standing gates** — `make typecheck`, `make test`, `make check-fixed-point`. Stdlib-only: compiler does not import `std/actor`, so bitcode fixed point should be unchanged; still run it. `make native-test` (or `./mn test`) for `actor.mnd` doctests. Never weaken equality, timeouts, or stress flags to pass.

---

## Agreement and regression

- **Agreement:** Same `.mnd` fixture, same expected stdout, interpreter (`menard.ts run`) and native (`mn build` + run) in `actor.test.ts` — same pattern as CONC-01/02.
- **Could break:** `tests/actor/basic.mnd` (call/serve/cancel/escalate), serve doctests, examples that `Actor.call` then `cancel` (`user-manager`, HTTP user-manager). Pending/hooks must not change successful `Ok` replies or post-death `cast` → `ActorDead`.
- **Regression that would have caught this:** `call-death.mnd` “die-after-receive” (actor dequeues `Ask`, returns without `send`; caller `call` with wait-cell sync). Without pending close it hangs until the test runner timeout; with the fix it returns `ActorDead` promptly on both hosts.

---

## Out of scope

- Timeouts as the fix for death (`call-timeout` / relying on CONC-02).
- Global caller registry; OTP links/monitors; new public `Ask` / `Mailbox` APIs.
- Queue retraction for non-`Ask` messages; rewriting custom `spawn` bodies that ignore pending (documented: use `call`/`serve*` or register on the Pid).
- CONC-06 supervision, CONC-07 mailbox edges, runtime/interpreter task changes, panic recovery inside the process.
