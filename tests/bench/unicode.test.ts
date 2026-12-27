/**
 * LIB-03 performance sanity: a 1 MiB mixed-width UTF-8 string through
 * String.chars, chars-replacing, char-count, and from-chars on the
 * interpreter and on a native build. The workload is exactly 1,048,576
 * bytes (65536 copies of a 16-byte pattern) and 655,360 scalars, so any
 * per-character quadratic scan or per-iteration stack alloca shows up
 * immediately as a timeout, crash, or wrong output.
 *
 * Measured in this workspace (Apple/Homebrew clang):
 * - interpreter: ~28s; threshold 120s leaves >4x headroom
 * - native (-O2 from src/mn.mnd): ~1.9s; threshold 15s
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

const INTERPRETER_1M_MS = 120_000;
const NATIVE_1M_MS = 15_000;

const BENCH_1M = `import std/string as String
import std/string-buffer as Buf

let count-chars(cs: List Char) -> Int =
  loop (rest = cs, n = 0)
    match (rest)
      | [] -> n
      | _ :: tail -> recur(tail, n + 1)

let main() -> Int {
  let pattern = "A\\u{E9}\\u{20AC}\\u{1F600}BCDEF\\n"
  let sb = Buf.new()
  loop (i = 0)
    if (i >= 65536) -> () |
    {
      Buf.append!(sb, pattern)
      recur(i + 1)
    }
  let s = Buf.to-str(sb)
  let byte-count = String.length(s)
  let scalar-count = match (String.char-count(s))
    | Ok(n) -> n
    | Err(_) -> -1
  let decoded = match (String.chars(s))
    | Ok(cs) -> cs
    | Err(_) -> []
  let decoded-count = count-chars(decoded)
  let encoded = String.from-chars(decoded)
  let replaced-count = count-chars(String.chars-replacing(s))
  println(byte-count)
  println(scalar-count)
  println(decoded-count)
  println(String.length(encoded))
  println(encoded == s)
  println(replaced-count)
  0
}
`;

const EXPECTED_1M = "1048576\n655360\n655360\n1048576\ntrue\n655360\n";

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

describe("LIB-03 Unicode bench", () => {
  test("1 MiB Unicode text passes perf sanity without stack growth", () => {
    const interp = interpret(new TextEncoder().encode(BENCH_1M), join(ROOT, "tests/bench/unicode-1m.mnd"));
    expect(interp.ok).toBe(true);
    expect(interp.stdout).toBe(EXPECTED_1M);
    expect(interp.ms).toBeLessThan(INTERPRETER_1M_MS);

    if (clang === null) return;
    const dir = mkdtempSync(join(tmpdir(), "menard-unicode-bench-"));
    try {
      const programPath = join(dir, "unicode-1m.mnd");
      const bcPath = join(dir, "unicode-1m.bc");
      const bin = join(dir, "unicode-1m");
      writeFileSync(programPath, BENCH_1M);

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
      expect(ran.stdout).toBe(EXPECTED_1M);
      expect(ms).toBeLessThan(NATIVE_1M_MS);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 240_000);
});
