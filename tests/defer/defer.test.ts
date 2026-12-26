/**
 * Build F — language defer (interpreter).
 */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { taskResetForTests } from "../../host/src/interp/task.ts";

const ROOT = join(import.meta.dir, "../..");

function runInterpreter(fixture: string): { status: number | null; stdout: string; stderr: string } {
  taskResetForTests();
  const r = spawnSync(
    process.execPath,
    ["run", "host/src/cli/menard.ts", "run", fixture],
    { cwd: ROOT, encoding: "utf8", timeout: 60_000 },
  );
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}

function runNative(
  fixture: string,
  env: NodeJS.ProcessEnv = {},
): { status: number | null; stdout: string; stderr: string } {
  const dir = mkdtempSync(join(tmpdir(), "menard-defer-"));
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
        fixture,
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
      timeout: 60_000,
      env: { ...process.env, ...env },
    });
    return {
      status: native.status,
      stdout: native.stdout ?? "",
      stderr: native.stderr ?? "",
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("Build F defer", () => {
  test("interpreter: LIFO + cancel cleanup", () => {
    const r = runInterpreter("tests/defer/basic.mnd");
    expect(r.stderr).not.toContain("panic");
    expect(r.status).toBe(0);
    expect(r.stdout).toBe("321\n1\n");
  });

  test.skipIf(!Bun.which("clang"))(
    "native: LIFO + cancel cleanup under GC stress",
    () => {
      const r = runNative("tests/defer/basic.mnd", {
        MENARD_GC_STRESS: "1",
        MENARD_HEAP_VERIFY: "1",
      });
      expect(r.stderr).toBe("");
      expect(r.status).toBe(0);
      expect(r.stdout).toBe("321\n1\n");
    },
    { timeout: 180_000 },
  );

  test("interpreter: panicking defer stops later cleanups", () => {
    const r = runInterpreter("tests/defer/defer-panics.mnd");
    expect(r.status).toBe(1);
    expect(r.stdout).toBe("start\nbody\nruns-first\n");
    expect(r.stderr).toContain("panic: boom");
    expect(r.stderr).not.toContain("never-later");
    expect(r.stderr).not.toContain("after-block");
  });

  test.skipIf(!Bun.which("clang"))(
    "native: panicking defer stops later cleanups",
    () => {
      const r = runNative("tests/defer/defer-panics.mnd");
      expect(r.status).toBe(1);
      expect(r.stdout).toBe("start\nbody\nruns-first\n");
      expect(r.stderr).toContain("panic: boom");
      expect(r.stderr).not.toContain("never-later");
      expect(r.stderr).not.toContain("after-block");
    },
    { timeout: 180_000 },
  );
});
