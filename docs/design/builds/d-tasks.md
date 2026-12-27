# Build D — Task runtime + public `Task.*`

**Status:** done (native + interpreter acceptance green).  
**Blocks:** Build E (mailbox / actor).  
**Architecture:** [design-libraries-concurrency.md](../libraries-concurrency.md) §3.3.2 / §3.10.1.  
**Prior gate:** [build-c-suspension.md](c-suspension.md).

## Decisions

| # | Decision |
|---|---|
| 1 | Platform module: `std/task` (`import std/task as Task`). |
| 2 | Internal seam remains `std/sched` (harness + wait cells). Apps must not import it. |
| 3 | `Task.join` → `Result a Cancelled` (`Cancelled` unit ADT). |
| 4 | `Task.cancel` is public; scope exit also cancels unfinished children. |
| 5 | Scope: `Task.scope(body)` + `Task.spawn-in(scope, thunk)` + bare `Task.spawn`. |
| 6 | Atomic wait: runtime **wait cells** (`mn_task_wait_new` / `wait` / `notify`) with sticky notify. Build E: multi-waiter FIFO; `wait` → `Result` (cancel soft-resume). Not Platform API. |
| 7 | Handles: `type Task[a] = Tid(Int)` (ctor name `Tid` so the module alias `Task` is free). Debug via `Task.id`. |
| 8 | Fairness: cooperative `Task.yield` only; no priorities. |
| 9 | Join from any task (Build C main-only restriction lifted). |

## Layering

| Layer | Role |
|---|---|
| `stdlib/task.mnd` | Platform API — no `extern`; wraps `std/sched` |
| `stdlib/sched.mnd` | Internal seam — `mn_task_*` including wait cells and `suspend-for-test` / `resume` |
| `runtime/src/task.c` + `host/src/interp/task.ts` | Dual-host scheduler, fibers / Cont, wait cells, cancel |

**No public park/wake.** `Sched.resume` and `Sched.suspend-for-test` stay harness-only.

## Wait-cell guarantee

`mn_task_wait(cell)` and `mn_task_notify(cell)` are atomic at the runtime boundary: no Menard runs between the notified-bit check and park. Notify-before-wait is sticky; the waiter returns without sleeping. Build E extends cells to a **multi-waiter FIFO** (notify wakes ≤1) and makes `wait` return `Result Unit Unit` so cancel soft-resumes with `Err` (see [build-e-actors.md](e-actors.md)).

## Cancel matrix (D)

| Situation | Outcome |
|---|---|
| `Task.join` on a cancelled task | `Err(Cancelled)` |
| `Task.cancel` on runnable / suspended | Mark cancelled; wake joiners / wait-cell waiters |
| `Task.cancel` while target is running | Cooperative: takes effect at next park / yield / wait |
| `Task.scope` exit | Cancel each child id, then join each |

## Ownership and lifetime

A completed task record stays joinable until its handle is spent or its scope
prunes it. `Task.join` is non-consuming: every joiner observes the same result,
and active joiners delay retirement. `Task.release(handle)` spends a handle
after completion, or cancels and orphans a live task; `Task.prune(scope)`
releases terminal children and drops them from the scope list, while keeping
live children. `Task.scope` exit cancels and joins its children, then releases
them and clears the scope. Cancel and `join-timeout` preserve the handle: a
timed-out child keeps running and can be joined or released later.

The seam exposes `mn_task_release`, `mn_task_status`,
`mn_task_cell_release` and `mn_task_count` for this lifecycle. Reclamation
happens only at scheduler safe points:

- `release_exec` frees the fiber stack, shadow stack, closure and defers for a
  terminal task after its fiber has swapped back (or it never started).
- `maybe_retire_task` removes a released, terminal record with no active
  joiners from the scheduler's global list, releases its done cell and returns
  the record to the pool. A stale id then reports status `-1`.
- `maybe_free_cell` (via `cell_release_internal`) frees a wait cell only when
  it is released and has no waiters, timers, I/O references or wait references.

Task and wait-cell ids are monotonic and never reused, so a stale handle cannot
alias a later task or cell. Both hosts mirror the same rules: the native
runtime uses `MnTask`/`MnWaitCell`, and the interpreter uses `InterpTask` /
`InterpWaitCell` with `releaseExec` and `maybeRetireTask`.

## Wait-cell lifetime

A wait cell is created by `Sched.wait-new` or an internal park (sleep, net/TLS
I/O, mailbox receive/space, supervisor park). Ownership ends through
`Sched.release-cell`, `close` (`notify-all`) on a mailbox, or a module's
deferred cleanup. The runtime's reference counts keep the cell alive until all
parked waiters have left (`waiters`/`wait_refs`), timers have been disarmed
(`timers`), and I/O registrations have dropped (`io_refs`). Closing with
`notify-all` marks the cell closed and wakes every waiter; late waits return
without parking. `Task.sleep-ms` releases its timer cell after wake or cancel,
net parking unrefs its I/O registration and releases the cell after the wait,
`Actor.mailbox` close releases both receive/space cells, and the supervisor
releases its park cell via `defer`.

## Steady-state bound

After repeated batches of spawn/join/release and scope prune, the scheduler
counters `Sched.count-live-tasks`, `Sched.count-exec`, `Sched.count-cells` and
`Sched.count-timers` return to their baseline. A completed task retained only
by an unspent handle keeps its record and result, but not captured closures or
fiber stacks. Long-lived loops call `Task.prune(scope)` on every iteration:
`Http.serve-on` prunes the serve scope at the top of each accept-loop iteration
so handler records and scope entries do not accumulate across requests.
Lifetime suites pin these bounds under `MENARD_GC_STRESS=1` and
`MENARD_HEAP_VERIFY=1`: `tests/task/lifetime.test.ts`,
`tests/gc-stress/reclaim.test.ts`, `tests/actor/lifetime.test.ts` and
`tests/http/serve-lifetime.test.ts`.

## Suspend catalogue (v1)

May suspend: `Task.join`, `Task.yield`, `Task.scope` (exit path via join), and internal wait-cell wait (for E).  
Must not suspend: pure stdlib ops, non-listed seam calls.

## What Build E can rely on

- Public `Task.spawn` / `join` / `cancel` / `yield` / `scope` / `spawn-in`
- Wait cells for mailbox receive (via `std/sched` or a thin future wrapper)
- Shared `Ref` across tasks under the single mutator
- Cancel unblocks join (and will unblock receive once E wires it)

## Known limitations

- `Task.spawn-in` is correct on the interpreter and on native without GC stress; under `MENARD_GC_STRESS` a cross-module rooting flake remains — acceptance tests use an equivalent local helper (`Http.serve-on` uses a local `spawn-handler` for this reason). Prefer fixing emitter rooting before E leans hard on `spawn-in` in stress suites.
- No priorities / preemption.
- Wait cells were single-waiter in D; multi-waiter + cancel-returning wait landed in E.
