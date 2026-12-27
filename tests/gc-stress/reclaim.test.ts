/**
 * CONC-15 GC-stress reclamation. Finished tasks retain only their record and
 * result while joinable: captured closures and fiber stacks are reclaimed.
 * Batches of spawn/join/release/sleep/scope-prune keep the scheduler and the
 * retained heap bounded. The cap is the measured high water (98960 bytes for
 * this workload) with headroom; retaining even one 32 KiB captured closure per
 * finished handle would exceed it.
 */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { taskResetForTests } from "../../host/src/interp/task.ts";

const ROOT = join(import.meta.dir, "../..");
const FIXTURE = "tests/gc-stress/reclaim.mnd";
const EXPECTED = "joinable:1:1\nbatches:1:1:1:1\n";
const STRESS_ENV = { MENARD_GC_STRESS: "1", MENARD_HEAP_VERIFY: "1" };
const RETAINED_CAP = 256 * 1024;
const clang = Bun.which("clang") !== null;

type Run = {
  status: number | null;
  stdout: string;
  stderr: string;
  traceText: string;
};

let interpRun: Run | null = null;
let nativeRun: Run | null = null;

function parseMajors(text: string): { size: number; freed: number }[] {
  const majors: { size: number; freed: number }[] = [];
  for (const line of text.split("\n")) {
    if (!line.startsWith("gc major ")) continue;
    const size = Number(line.match(/size=(\d+)/)?.[1]);
    const freed = Number(line.match(/freed=(\d+)/)?.[1]);
    expect(Number.isFinite(size)).toBe(true);
    expect(Number.isFinite(freed)).toBe(true);
    expect(freed).toBeLessThanOrEqual(size);
    majors.push({ size, freed });
  }
  return majors;
}

function runInterpreter(): Run {
  taskResetForTests();
  const r = spawnSync(
    process.execPath,
    ["run", "host/src/cli/menard.ts", "run", FIXTURE],
    { cwd: ROOT, encoding: "utf8", timeout: 120_000, env: { ...process.env, ...STRESS_ENV } },
  );
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, traceText: "" };
}

function runNative(): Run {
  const dir = mkdtempSync(join(tmpdir(), "menard-gc-reclaim-"));
  const binary = join(dir, "reclaim");
  const trace = join(dir, "gc-trace.log");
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
    if (built.error) throw built.error;
    if (built.status !== 0) {
      return { status: built.status, stdout: built.stdout, stderr: built.stderr, traceText: "" };
    }
    const native = spawnSync(binary, [], {
      cwd: ROOT,
      encoding: "utf8",
      timeout: 120_000,
      env: {
        ...process.env,
        ...STRESS_ENV,
        MENARD_GC_TRACE: "1",
        MENARD_GC_TRACE_OUT: trace,
      },
    });
    if (native.error) throw native.error;
    return {
      status: native.status,
      stdout: native.stdout,
      stderr: native.stderr,
      traceText: readFileSync(trace, "utf8"),
    };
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
    const majors = parseMajors(n.traceText);
    expect(majors.length).toBeGreaterThanOrEqual(2);
    for (const m of majors) {
      expect(m.size - m.freed).toBeLessThanOrEqual(RETAINED_CAP);
    }
  }
}

describe("CONC-15 gc reclaim", () => {
  const opts = { timeout: 300_000 };

  test(
    "captured closures and fiber stacks are reclaimed while the result remains joinable",
    () => {
      expectBothHosts();
      expect(interpreter().stdout).toContain("joinable:1:1");
      const n = native();
      if (n !== null) expect(n.stdout).toContain("joinable:1:1");
    },
    opts,
  );

  test(
    "batches of spawn, join, release, sleep and scope prune retain a bounded live set under GC stress",
    () => {
      expectBothHosts();
      expect(interpreter().stdout).toContain("batches:1:1:1:1");
      const n = native();
      if (n !== null) expect(n.stdout).toContain("batches:1:1:1:1");
    },
    opts,
  );
});
