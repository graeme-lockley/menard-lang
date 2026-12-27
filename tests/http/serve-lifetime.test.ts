/**
 * CONC-15 long-running Http.serve-on lifetime acceptance (native only).
 * Across warmup and request phases the scheduler records, execution resources,
 * wait cells and timers stay at the post-warmup steady state; handler task
 * records/scope entries do not accumulate. Under GC stress and heap
 * verification the process RSS and retained old-space heap stay bounded, and
 * cancelling the server returns every scheduler count to the pre-server
 * baseline.
 */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "../..");
const FIXTURE = "tests/http/serve-lifetime.mnd";
const STRESS_ENV = { MENARD_GC_STRESS: "1", MENARD_HEAP_VERIFY: "1" };
const EXPECTED = [
  "ready:1",
  "phase:1:1",
  "phase:2:1",
  "phase:3:1",
  "phase:4:1",
  "phase:5:1",
  "phase:6:1",
  "phases:1",
  "final:1",
  "",
].join("\n");
/** Measured peak RSS under GC stress is ~36 MiB; a leaked 256 KiB fiber
 * stack per request (72 requests) would add ~18 MiB and exceed this cap. */
const RSS_CAP_KB = 48 * 1024;
/** Retained old-space bytes after a major collection. Measured high water is
 * below 10 KiB; leaking one 8 KiB response body per request exceeds it. */
const RETAINED_CAP = 128 * 1024;

describe("CONC-15 serve-on lifetime", () => {
  test.skipIf(!Bun.which("clang"))(
    "records, cells, retained heap and RSS stay bounded across request phases",
    async () => {
      const dir = mkdtempSync(join(tmpdir(), "menard-serve-lifetime-"));
      const binary = join(dir, "serve-lifetime");
      const trace = join(dir, "gc-trace.log");
      let proc: ReturnType<typeof Bun.spawn> | null = null;
      let timer: ReturnType<typeof setInterval> | null = null;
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

        const rssSamples: number[] = [];
        const child = Bun.spawn([binary], {
          cwd: ROOT,
          stdout: "pipe",
          stderr: "pipe",
          env: {
            ...process.env,
            ...STRESS_ENV,
            MENARD_GC_TRACE: "1",
            MENARD_GC_TRACE_OUT: trace,
          },
        });
        proc = child;
        timer = setInterval(() => {
          const r = spawnSync("ps", ["-o", "rss=", "-p", String(child.pid)], {
            encoding: "utf8",
          });
          const kb = Number(r.stdout.trim());
          if (Number.isFinite(kb) && kb > 0) rssSamples.push(kb);
        }, 10);

        const [stdout, stderr, status] = await Promise.all([
          new Response(child.stdout).text(),
          new Response(child.stderr).text(),
          child.exited,
        ]);
        if (timer) clearInterval(timer);
        timer = null;

        expect(stderr).toBe("");
        expect(status).toBe(0);
        expect(stdout).toBe(EXPECTED);

        expect(rssSamples.length).toBeGreaterThan(5);
        const peakRssKb = Math.max(...rssSamples);
        expect(peakRssKb).toBeLessThanOrEqual(RSS_CAP_KB);

        const traceText = readFileSync(trace, "utf8");
        const majors: { size: number; freed: number }[] = [];
        for (const line of traceText.split("\n")) {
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
        if (timer) clearInterval(timer);
        if (proc) {
          try {
            proc.kill();
          } catch {
            /* already exited */
          }
        }
        rmSync(dir, { recursive: true, force: true });
      }
    },
    { timeout: 300_000 },
  );
});
