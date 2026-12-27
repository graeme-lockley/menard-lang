/**
 * CONC-15 dual-host task and wait-cell lifetime acceptance.
 * The fixture exercises repeated/concurrent joins, cancel/timeout handles,
 * release of finished and orphaned tasks, scope prune and steady-state counts.
 * Both hosts run with GC stress and heap verification enabled.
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
const EXPECTED = [
  "case1:41:41:3:-1:-1",
  "case2:9:9:9:9",
  "case3:1:11:3:-1:-1:-1:4:-1",
  "case4:1:1",
  "case5:1:1:-1:-1:0:-1:1:0:-1",
  "case6:1:1:1:1",
  "",
].join("\n");

function runInterpreter(): { status: number | null; stdout: string; stderr: string } {
  taskResetForTests();
  const r = spawnSync(
    process.execPath,
    ["run", "host/src/cli/menard.ts", "run", FIXTURE],
    { cwd: ROOT, encoding: "utf8", timeout: 120_000, env: { ...process.env, ...STRESS_ENV } },
  );
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

function runNative(): { status: number | null; stdout: string; stderr: string } {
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

describe("CONC-15 task lifetime", () => {
  test("interpreter: reclamation and steady state under GC stress", () => {
    const r = runInterpreter();
    expect(r.stderr).not.toContain("panic");
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(EXPECTED);
  }, 180_000);

  test.skipIf(!Bun.which("clang"))(
    "native: reclamation and steady state under GC stress",
    () => {
      const r = runNative();
      expect(r.stderr).toBe("");
      expect(r.status).toBe(0);
      expect(r.stdout).toBe(EXPECTED);
    },
    { timeout: 300_000 },
  );
});
