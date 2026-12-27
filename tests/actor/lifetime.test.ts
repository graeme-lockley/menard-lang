/**
 * CONC-15 dual-host mailbox/actor wait-cell lifetime acceptance.
 * Closing a mailbox wakes and releases parked receiver cells; actor finish
 * closes its mailbox and returns scheduler counts to baseline.
 */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { taskResetForTests } from "../../host/src/interp/task.ts";

const ROOT = join(import.meta.dir, "../..");
const FIXTURE = "tests/actor/lifetime.mnd";
const STRESS_ENV = { MENARD_GC_STRESS: "1", MENARD_HEAP_VERIFY: "1" };
const clang = Bun.which("clang") !== null;
const EXPECTED = "1\n1\n1\n";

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
  const dir = mkdtempSync(join(tmpdir(), "menard-actor-lifetime-"));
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

describe("CONC-15 actor lifetime", () => {
  const opts = { timeout: 300_000 };

  test(
    "closing a mailbox releases its wait cells after parked receivers leave",
    () => {
      expectBothHosts();
      expect(interpreter().stdout.split("\n")[0]).toBe("1");
    },
    opts,
  );

  test(
    "actor finish closes the mailbox and releases cells",
    () => {
      expectBothHosts();
      expect(interpreter().stdout.split("\n")[1]).toBe("1");
    },
    opts,
  );
});
