/**
 * CONC-15 long-running Http.serve-on lifetime acceptance (native only).
 * RSS is sampled at every ready/phase/final marker, not on a timer. Across
 * warmup and request phases the scheduler records, execution resources, wait
 * cells and timers stay at the post-warmup steady state; handler task
 * records/scope entries do not accumulate. Under GC stress and heap
 * verification the process RSS, retained old-space heap in MENARD_GC_TRACE
 * and exit MENARD_GC_STATS old_bytes stay bounded, and cancelling the server
 * returns every scheduler count to the pre-server baseline.
 */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "../..");
const FIXTURE = "tests/http/serve-lifetime.mnd";
const STRESS_ENV = { MENARD_GC_STRESS: "1", MENARD_HEAP_VERIFY: "1" };
const EXPECTED_LINES = [
  "ready:1",
  "phase:1:1",
  "phase:2:1",
  "phase:3:1",
  "phase:4:1",
  "phase:5:1",
  "phase:6:1",
  "phases:1",
  "final:1",
];
const EXPECTED = [...EXPECTED_LINES, ""].join("\n");
const clang = Bun.which("clang") !== null;
/** Measured peak RSS under GC stress is ~36 MiB; a leaked 256 KiB fiber
 * stack per request (72 requests) would add ~18 MiB and exceed this cap. */
const RSS_CAP_KB = 48 * 1024;
/** Retained old-space bytes after a major collection. Measured high water is
 * below 10 KiB; leaking one 8 KiB response body per request exceeds it. */
const RETAINED_CAP = 128 * 1024;
/** Cumulative old-space allocation is exercised by MENARD_GC_STATS; the
 * retained bound itself comes from MENARD_GC_TRACE major collections. */

type ServeResult = {
  status: number;
  stdout: string;
  stderrNonStats: string[];
  statsLine: string | null;
  traceText: string;
  rssByLine: { line: string; rssKb: number }[];
  peakRssKb: number;
};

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

async function runServeLifetime(): Promise<ServeResult> {
  const dir = mkdtempSync(join(tmpdir(), "menard-serve-lifetime-"));
  const binary = join(dir, "serve-lifetime");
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
      throw new Error(`serve-lifetime build failed: ${built.stderr}`);
    }

    const child = Bun.spawn([binary], {
      cwd: ROOT,
      stdout: "pipe",
      stderr: "pipe",
      env: {
        ...process.env,
        ...STRESS_ENV,
        MENARD_GC_TRACE: "1",
        MENARD_GC_TRACE_OUT: trace,
        MENARD_GC_STATS: "1",
      },
    });

    const rssByLine: { line: string; rssKb: number }[] = [];
    const sampleRss = (line: string): void => {
      const r = spawnSync("ps", ["-o", "rss=", "-p", String(child.pid)], {
        encoding: "utf8",
      });
      const kb = Number(r.stdout.trim());
      if (Number.isFinite(kb) && kb > 0) rssByLine.push({ line, rssKb: kb });
    };
    const stderrPromise = new Response(child.stderr).text();
    const exitedPromise = child.exited;
    const dec = new TextDecoder();
    const reader = child.stdout.getReader();
    let stdout = "";
    let pending = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const text = dec.decode(value, { stream: true });
      stdout += text;
      pending += text;
      for (;;) {
        const idx = pending.indexOf("\n");
        if (idx < 0) break;
        const line = pending.slice(0, idx);
        pending = pending.slice(idx + 1);
        sampleRss(line);
      }
    }
    const tail = dec.decode();
    if (tail.length > 0) {
      stdout += tail;
      pending += tail;
    }
    if (pending.length > 0) sampleRss(pending);

    const [stderr, status] = await Promise.all([stderrPromise, exitedPromise]);
    const stderrLines = stderr.split("\n").filter((line) => line.length > 0);
    const statsLines = stderrLines.filter((line) => line.startsWith("mn_gc_stats "));
    const stderrNonStats = stderrLines.filter((line) => !line.startsWith("mn_gc_stats "));
    const traceText = readFileSync(trace, "utf8");
    return {
      status,
      stdout,
      stderrNonStats,
      statsLine: statsLines[0] ?? null,
      traceText,
      rssByLine,
      peakRssKb: Math.max(0, ...rssByLine.map((s) => s.rssKb)),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

let servePromise: Promise<ServeResult> | null = null;

function serveRun(): Promise<ServeResult> {
  if (servePromise === null) servePromise = runServeLifetime();
  return servePromise;
}

describe("CONC-15 serve-on lifetime", () => {
  const opts = { timeout: 300_000 };

  test.skipIf(!clang)(
    "long-running serve-on keeps RSS, scheduler records, cells and retained heap bounded",
    async () => {
      const r = await serveRun();
      expect(r.stderrNonStats).toEqual([]);
      expect(r.status).toBe(0);
      expect(r.stdout).toBe(EXPECTED);

      expect(r.statsLine).not.toBeNull();
      const major = Number(r.statsLine!.match(/major=(\d+)/)?.[1]);
      const minor = Number(r.statsLine!.match(/minor=(\d+)/)?.[1]);
      const oldBytes = Number(r.statsLine!.match(/old_bytes=(\d+)/)?.[1]);
      expect(Number.isFinite(major)).toBe(true);
      expect(Number.isFinite(minor)).toBe(true);
      expect(Number.isFinite(oldBytes)).toBe(true);
      expect(major).toBeGreaterThanOrEqual(2);
      expect(minor).toBeGreaterThan(0);
      expect(oldBytes).toBeGreaterThan(0);

      const rss = r.rssByLine.map((s) => s.rssKb);
      expect(rss.length).toBe(EXPECTED_LINES.length);
      expect(r.peakRssKb).toBeLessThanOrEqual(RSS_CAP_KB);

      const majors = parseMajors(r.traceText);
      expect(majors.length).toBeGreaterThanOrEqual(2);
      expect(major).toBe(majors.length);
      for (const m of majors) {
        expect(m.size - m.freed).toBeLessThanOrEqual(RETAINED_CAP);
      }
    },
    opts,
  );

  test.skipIf(!clang)(
    "handler task records and scope entries do not accumulate across request phases",
    async () => {
      const r = await serveRun();
      expect(r.stderrNonStats).toEqual([]);
      expect(r.status).toBe(0);
      expect(r.stdout).toBe(EXPECTED);

      for (const marker of EXPECTED_LINES) {
        const sample = r.rssByLine.find((s) => s.line === marker);
        expect(sample).toBeDefined();
        expect(sample!.rssKb).toBeGreaterThan(0);
      }
      const lines = r.stdout.trimEnd().split("\n");
      expect(lines.filter((line) => line.startsWith("phase:"))).toEqual([
        "phase:1:1",
        "phase:2:1",
        "phase:3:1",
        "phase:4:1",
        "phase:5:1",
        "phase:6:1",
      ]);
      expect(lines[lines.length - 1]).toBe("final:1");
    },
    opts,
  );
});
