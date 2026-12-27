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

describe("CONC-15 gc reclaim", () => {
  test("interpreter: closure/stack release and steady-state counts", () => {
    taskResetForTests();
    const r = spawnSync(
      process.execPath,
      ["run", "host/src/cli/menard.ts", "run", FIXTURE],
      { cwd: ROOT, encoding: "utf8", timeout: 120_000, env: { ...process.env, ...STRESS_ENV } },
    );
    expect(r.stderr).not.toContain("panic");
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(EXPECTED);
  }, 180_000);

  test.skipIf(!Bun.which("clang"))(
    "native: major collections retain a bounded live set under GC stress",
    () => {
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
        expect(built.status).toBe(0);
        expect(built.stderr).not.toContain("error");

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
        expect(native.stderr).toBe("");
        expect(native.status).toBe(0);
        expect(native.stdout).toBe(EXPECTED);

        const text = readFileSync(trace, "utf8");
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
        expect(majors.length).toBeGreaterThanOrEqual(2);
        for (const m of majors) {
          expect(m.size - m.freed).toBeLessThanOrEqual(RETAINED_CAP);
        }
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
    { timeout: 300_000 },
  );
});
