/**
 * LIB-04 performance thresholds: 100,000-element List.sort and List.sort-by
 * on the interpreter and on a native build, plus the static pool's sort over
 * thousands of distinct Str literals.
 *
 * Measured on this workspace (2026-12-27, Apple/Homebrew clang):
 * - interpreter 100k sort + sort-by: ~18.6s; threshold 60s leaves >3x headroom
 * - native 100k sort + sort-by (built with the production -O2 flags from
 *   src/mn.mnd): ~1.2s; threshold 5s (the old insertion sort takes hours at 100k)
 * - in-process pool-dump over 2000 distinct literals: old insertion sort
 *   ~7.4-8.6s, new List.sort ~3.6-5.3s; threshold 6.5s fails insertion sort
 *
 * The old O(n²) insertion sort cannot pass any of these thresholds.
 */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { run } from "../../host/src/interp/pipeline.ts";
import { createLiveHost } from "../../host/src/host/index.ts";
import {
  opensslCflags,
  opensslLibs,
  runtimeInclude,
  runtimeThirdPartyInclude,
  runtimeLibSrcs,
} from "../helpers/runtime-link.ts";

const ROOT = join(import.meta.dir, "..", "..");

const INTERPRETER_100K_MS = 60_000;
const NATIVE_100K_MS = 5_000;
const POOL_2000_MS = 6_500;

const BENCH_100K = `import std/list as List

let range-desc(lo: Int, hi: Int, acc: List Int) -> List Int =
  loop (i = lo, out = acc)
    if (i > hi) -> out | recur(i + 1, i :: out)

let range-asc(lo: Int, hi: Int, acc: List Int) -> List Int =
  loop (i = hi, out = acc)
    if (i < lo) -> out | recur(i - 1, i :: out)

let count-onto(xs: List Int, acc: Int) -> Int =
  loop (rest = xs, n = acc)
    match (rest)
      | [] -> n
      | _ :: t -> recur(t, n + 1)

let at-onto(i: Int, xs: List Int) -> Int =
  loop (k = i, rest = xs)
    match (rest)
      | [] -> -1
      | h :: t -> if (k <= 0) -> h | recur(k - 1, t)

let main() -> Int {
  let desc = range-desc(0, 99999, [])
  let asc = range-asc(0, 99999, [])
  let sorted = List.sort(desc)
  let by = List.sort-by(fn (n: Int) -> Int = 0 - n, asc)
  println(count-onto(sorted, 0))
  println(at-onto(0, sorted) + at-onto(99999, sorted))
  println(count-onto(by, 0))
  println(at-onto(0, by) + at-onto(99999, by))
  0
}
`;

const EXPECTED_100K = "100000\n99999\n100000\n99999\n";

function whichTool(name: string): string | null {
  const onPath = Bun.which(name);
  if (onPath !== null) return onPath;
  for (const prefix of ["/opt/homebrew/opt/llvm/bin", "/usr/local/opt/llvm/bin"]) {
    const candidate = join(prefix, name);
    try {
      readFileSync(candidate);
      return candidate;
    } catch {
      /* absent */
    }
  }
  return null;
}

const clang = whichTool("clang");
const RUNTIME_LIB_SRCS = runtimeLibSrcs(ROOT);
const RUNTIME_INCLUDE = runtimeInclude(ROOT);
const RUNTIME_THIRD_PARTY = runtimeThirdPartyInclude(ROOT);

function interpret(source: Uint8Array, path: string): { ok: boolean; stdout: string; ms: number } {
  const stdoutChunks: Uint8Array[] = [];
  const host = createLiveHost({
    realFs: true,
    argv: [],
    stdout: { write: (b) => stdoutChunks.push(b) },
    stderr: { write: () => {} },
  });
  const t0 = performance.now();
  const r = run(source, { path, host });
  const ms = performance.now() - t0;
  const stdout = stdoutChunks.map((b) => new TextDecoder().decode(b)).join("");
  return { ok: r.ok, stdout, ms };
}

function compileRuntime(dir: string): { status: number; stderr: string; objs: string[] } {
  const r = spawnSync(
    clang!,
    [
      "-O2",
      "-std=c11",
      "-D_DEFAULT_SOURCE",
      "-I",
      RUNTIME_INCLUDE,
      "-I",
      RUNTIME_THIRD_PARTY,
      ...opensslCflags(),
      "-c",
      ...RUNTIME_LIB_SRCS,
    ],
    { cwd: dir, encoding: "utf-8" },
  );
  const objs = RUNTIME_LIB_SRCS.map((src) => join(dir, basename(src).replace(/\.c$/, ".o")));
  return { status: r.status ?? 1, stderr: r.stderr ?? "", objs };
}

function emitStage0(programPath: string, bcPath: string): { ok: boolean; stderr: string } {
  const entryPath = join(ROOT, "src/mn.mnd");
  const source = readFileSync(entryPath);
  const stderrChunks: Uint8Array[] = [];
  const host = createLiveHost({
    realFs: true,
    argv: ["emit", programPath, bcPath],
    stdout: { write: () => {} },
    stderr: { write: (b) => stderrChunks.push(b) },
  });
  const r = run(source, { path: entryPath, host });
  const stderr = stderrChunks.map((b) => new TextDecoder().decode(b)).join("");
  if (!r.ok) {
    return {
      ok: false,
      stderr:
        r.kind === "diagnostics" ? stderr + JSON.stringify(r.diagnostics) : stderr + r.message,
    };
  }
  return { ok: (r.exitCode ?? 0) === 0, stderr };
}

describe("LIB-04 sort bench", () => {
  test("100k sort and sort-by stay under interpreter and native thresholds", () => {
    const interp = interpret(new TextEncoder().encode(BENCH_100K), join(ROOT, "tests/bench/sort-100k.mnd"));
    expect(interp.ok).toBe(true);
    expect(interp.stdout).toBe(EXPECTED_100K);
    expect(interp.ms).toBeLessThan(INTERPRETER_100K_MS);

    if (clang === null) return;
    const dir = mkdtempSync(join(tmpdir(), "menard-sort-bench-"));
    try {
      const programPath = join(dir, "sort-100k.mnd");
      const bcPath = join(dir, "sort-100k.bc");
      const bin = join(dir, "sort-100k");
      writeFileSync(programPath, BENCH_100K);

      const runtime = compileRuntime(dir);
      expect(runtime.stderr).toBe("");
      expect(runtime.status).toBe(0);

      const emitted = emitStage0(programPath, bcPath);
      expect(emitted.stderr).toBe("");
      expect(emitted.ok).toBe(true);

      const link = spawnSync(
        clang,
        ["-O2", bcPath, ...runtime.objs, "-lm", ...opensslLibs(), "-o", bin],
        { cwd: ROOT, encoding: "utf-8" },
      );
      expect(link.status).toBe(0);

      const t0 = performance.now();
      const ran = spawnSync(bin, [], { cwd: ROOT, encoding: "utf-8" });
      const ms = performance.now() - t0;
      expect(ran.stderr).toBe("");
      expect(ran.signal).toBeNull();
      expect(ran.status).toBe(0);
      expect(ran.stdout).toBe(EXPECTED_100K);
      expect(ms).toBeLessThan(NATIVE_100K_MS);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 180_000);

  test("pool collection sorts thousands of literals under threshold", () => {
    const dir = mkdtempSync(join(tmpdir(), "menard-pool-bench-"));
    try {
      const literals = Array.from({ length: 2000 }, (_, i) => `"s${String(i).padStart(5, "0")}"`);
      const programPath = join(dir, "pool-2000.mnd");
      writeFileSync(programPath, `let main() -> Int = length([${literals.join(", ")}])\n`);

      const entryPath = join(ROOT, "src/tools/pool-dump.mnd");
      const source = readFileSync(entryPath);
      const stdoutChunks: Uint8Array[] = [];
      const stderrChunks: Uint8Array[] = [];
      const host = createLiveHost({
        realFs: true,
        argv: [programPath],
        stdout: { write: (b) => stdoutChunks.push(b) },
        stderr: { write: (b) => stderrChunks.push(b) },
      });
      const t0 = performance.now();
      const r = run(source, { path: entryPath, host });
      const ms = performance.now() - t0;
      const stdout = stdoutChunks.map((b) => new TextDecoder().decode(b)).join("");
      const stderr = stderrChunks.map((b) => new TextDecoder().decode(b)).join("");
      expect(stderr).toBe("");
      expect(r.ok).toBe(true);
      const lines = stdout.trim().split("\n");
      expect(lines).toHaveLength(2000);
      expect(lines[0]).toBe('str "s00000"');
      expect(lines[1999]).toBe('str "s01999"');
      expect(ms).toBeLessThan(POOL_2000_MS);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);
});
