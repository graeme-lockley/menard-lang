/**
 * CONC-15 docs sync: task and wait-cell lifetime documentation matches the
 * live runtime symbols and release points, and the public Task table lists
 * every live export.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const taskSource = read("stdlib/task.mnd");
const schedSource = read("stdlib/sched.mnd");
const nativeTask = read("runtime/src/task.c");
const interpTask = read("host/src/interp/task.ts");
const httpSource = read("stdlib/http.mnd");
const tasksDoc = read("docs/design/builds/d-tasks.md");
const suspensionDoc = read("docs/design/builds/c-suspension.md");
const runtimeAbi = read("docs/runtime-abi.md");
const stdlib = read("docs/stdlib.md");
const decisions = read("docs/decisions.md");

function section(md: string, startHeading: string): string {
  const start = md.indexOf(startHeading);
  expect(start).toBeGreaterThanOrEqual(0);
  const level = startHeading.match(/^#+/)![0].length;
  const rest = md.slice(start + startHeading.length);
  const next = rest.search(new RegExp(`\\n#{1,${level}} `));
  return md.slice(start, next >= 0 ? start + startHeading.length + next : md.length);
}

const liveExports = [...taskSource.matchAll(/^pub\s+let\s+([A-Za-z0-9_-]+)/gm)].map(
  (m) => m[1]!,
);
const seamExports = [
  ...schedSource.matchAll(
    /^extern\s+(mn_task_(?:release|status|cell_release|count))\b/gm,
  ),
].map((m) => m[1]!);
const releasePoints = [
  "release_exec",
  "maybe_retire_task",
  "cell_release_internal",
  "maybe_free_cell",
];

describe("CONC-15 task lifetime documentation sync", () => {
  test("task lifetime docs match runtime symbols and release points", () => {
    expect(seamExports).toEqual([
      "mn_task_release",
      "mn_task_status",
      "mn_task_cell_release",
      "mn_task_count",
    ]);
    for (const sym of seamExports) {
      expect(nativeTask).toContain(`MnWord ${sym}(`);
    }
    for (const point of releasePoints) {
      expect(nativeTask).toContain(`static void ${point}(`);
    }
    const interpPoints = [
      "releaseExec",
      "maybeRetireTask",
      "cellReleaseInternal",
      "maybeFreeCell",
    ];
    for (const fn of interpPoints) {
      expect(interpTask).toContain(`function ${fn}(`);
    }
  });

  test("build doc owns the three lifetime sections and names the runtime symbols", () => {
    const ownership = section(tasksDoc, "## Ownership and lifetime");
    const waitCells = section(tasksDoc, "## Wait-cell lifetime");
    const steady = section(tasksDoc, "## Steady-state bound");
    for (const sym of seamExports) {
      expect(ownership).toContain(sym);
    }
    for (const point of releasePoints) {
      expect(ownership).toContain(point);
    }
    expect(ownership).toContain("monotonic");
    expect(ownership).toContain("never reused");
    expect(ownership).toContain("active joiners");
    expect(ownership).toContain("safe point");
    expect(ownership).toContain("| Resource | Owner | Release point | GC-root treatment |");
    for (const resource of [
      "Task record",
      "Fiber stack",
      "Shadow stack",
      "Captured closure",
      "Result",
      "Wait cell",
      "Scope child entry",
    ]) {
      expect(ownership).toContain(`| ${resource}`);
    }
    expect(waitCells).toContain("notify-all");
    expect(waitCells).toContain("waiters");
    expect(waitCells).toContain("timers");
    expect(waitCells).toContain("io_refs");
    expect(waitCells).toContain("wait_refs");
    expect(waitCells).toContain("mailbox");
    expect(waitCells).toContain("supervisor");
    expect(steady).toContain("count-live-tasks");
    expect(steady).toContain("count-exec");
    expect(steady).toContain("count-cells");
    expect(steady).toContain("count-timers");
    expect(steady).toContain("Http.serve-on");
    expect(steady).toContain("MENARD_GC_STRESS=1");
    expect(steady).toContain("MENARD_HEAP_VERIFY=1");
    expect(steady).toContain("retained Menard heap");
    expect(steady).toContain("resident memory");
    expect(steady).toContain("measured high water with headroom");
    expect(steady).toContain("256 KiB");
    expect(steady).toContain("48 MiB");
    expect(steady).toContain("128 KiB");
    expect(steady).toContain("MENARD_GC_STATS");
    expect(steady).toContain("MENARD_GC_TRACE");
    expect(tasksDoc).not.toContain("for the life of the process");
  });

  test("suspension doc and Http.serve-on reflect root visitation and scope prune", () => {
    const suspension = section(suspensionDoc, "### Lifetime and root visitation (CONC-15)");
    for (const text of [
      "mn_task_visit_roots",
      "release_exec",
      "releaseExec",
      "retained result",
      "shadow stack",
    ]) {
      expect(suspension).toContain(text);
    }
    expect(httpSource).toContain("Task.prune(scope)");
  });

  test("runtime ABI and decisions repeat the live seam and safe-point rules", () => {
    for (const sym of seamExports) {
      expect(runtimeAbi).toContain(sym);
      expect(decisions).toContain(sym);
      expect(tasksDoc).toContain(sym);
    }
    for (const point of releasePoints) {
      expect(runtimeAbi).toContain(point);
    }
    expect(runtimeAbi).toContain("safe point");
    expect(runtimeAbi).toContain("monotonic");
    expect(runtimeAbi).toContain("active joiners");
    expect(decisions).toContain("CONC-15");
    expect(decisions).toContain("safe point");
    expect(decisions).toContain("monotonic");
    expect(decisions).toContain("never reused");
  });

  test("stdlib Task section documents every live export including release and prune", () => {
    const taskDoc = section(stdlib, "## Task");
    expect(liveExports).toContain("release");
    expect(liveExports).toContain("prune");
    for (const name of liveExports) {
      expect(taskDoc).toContain(`\`${name}(`);
    }
    expect(taskDoc).toContain("non-consuming");
    expect(taskDoc).toContain("active joiners");
    expect(taskDoc).toContain("monotonic");
    expect(taskDoc).toContain("never reused");
    expect(taskDoc).toContain("safe point");
  });
});
