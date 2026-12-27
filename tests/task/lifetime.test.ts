/**
 * CONC-15 dual-host task and wait-cell lifetime acceptance.
 * The fixture exercises repeated/concurrent joins, a join chain through a
 * parked joiner, cancel/timeout handles, release of finished and orphaned
 * tasks, scope prune and steady-state counts. Both hosts run with GC stress
 * and heap verification enabled.
 */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { taskResetForTests } from "../../host/src/interp/task.ts";

const ROOT = join(import.meta.dir, "../..");
const FIXTURE = "tests/task/lifetime.mnd";
const STRESS_ENV = { MENARD_GC_STRESS: "1", MENARD_HEAP_VERIFY: "1" };
const clang = Bun.which("clang") !== null;
const EXPECTED = [
  "case1:41:41:3:-1:-1",
  "case2:9:9:9:9",
  "case3:1:11:3:-1:-1:-1:4:-1",
  "case4:1:1",
  "case5:1:1:-1:-1:0:-1:1:0:-1",
  "case6:1:1:1:1",
  "case7:7:7:7",
  "",
].join("\n");

type Run = { status: number | null; stdout: string; stderr: string };

let interpRun: Run | null = null;
let nativeRun: Run | null = null;

function runInterpreter(): Run {
  taskResetForTests();
  const r = spawnSync(
    process.execPath,
    ["run", "host/src/cli/menard.ts", "run", FIXTURE],
    { cwd: ROOT, encoding: "utf8", timeout: 120_000, env: { ...process.env, ...STRESS_ENV } },
  );
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

function runNative(): Run {
  const dir = mkdtempSync(join(tmpdir(), "menard-task-lifetime-"));
  const binary = join(dir, "out");
  try {
    const built = spawnSync(
      process.execPath,
      [
        "run",
        "host/src/cli/menard.ts",
        "run",
        "src/mn.mnd",
        "--",
        "build",
        FIXTURE,
        "-o",
        binary,
        "--clean",
      ],
      { cwd: ROOT, encoding: "utf8", timeout: 180_000 },
    );
    if (built.status !== 0) {
      return { status: built.status, stdout: built.stdout, stderr: built.stderr };
    }
    const native = spawnSync(binary, [], {
      cwd: ROOT,
      encoding: "utf8",
      timeout: 120_000,
      env: { ...process.env, ...STRESS_ENV },
    });
    return { status: native.status, stdout: native.stdout, stderr: native.stderr };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function interpreter(): Run {
  if (interpRun === null) interpRun = runInterpreter();
  return interpRun;
}

function native(): Run | null {
  if (!clang) return null;
  if (nativeRun === null) nativeRun = runNative();
  return nativeRun;
}

function expectBothHosts(): void {
  const i = interpreter();
  expect(i.stderr).not.toContain("panic");
  expect(i.status).toBe(0);
  expect(i.stdout).toBe(EXPECTED);

  const n = native();
  if (n !== null) {
    expect(n.stderr).toBe("");
    expect(n.status).toBe(0);
    expect(n.stdout).toBe(EXPECTED);
  }
}

describe("CONC-15 task lifetime", () => {
  const opts = { timeout: 300_000 };

  test(
    "repeated join returns the same result while the handle is valid",
    () => {
      expectBothHosts();
      expect(interpreter().stdout).toContain("case1:41:41:3:-1:-1");
    },
    opts,
  );

  test(
    "concurrent joiners all receive the result",
    () => {
      expectBothHosts();
      expect(interpreter().stdout).toContain("case2:9:9:9:9");
    },
    opts,
  );

  test(
    "cancel and join-timeout preserve the handle until release",
    () => {
      expectBothHosts();
      expect(interpreter().stdout).toContain("case3:1:11:3:-1:-1:-1:4:-1");
    },
    opts,
  );

  test(
    "release retires a finished task and an orphaned live task",
    () => {
      expectBothHosts();
      expect(interpreter().stdout).toContain("case4:1:1");
    },
    opts,
  );

  test(
    "scope prune removes only completed children and keeps cancel/join guarantees",
    () => {
      expectBothHosts();
      expect(interpreter().stdout).toContain("case5:1:1:-1:-1:0:-1:1:0:-1");
    },
    opts,
  );

  test(
    "execution and cell counts return to baseline after batches",
    () => {
      expectBothHosts();
      expect(interpreter().stdout).toContain("case6:1:1:1:1");
    },
    opts,
  );

  test(
    "joining a parked joiner waits for the chain on both hosts",
    () => {
      expectBothHosts();
      expect(interpreter().stdout).toContain("case7:7:7:7");
    },
    opts,
  );
});
