/**
 * Hermetic programs under tests/corpus/, tests/semantic/ and examples/: the interpreter
 * and a binary compiled by stage0 must agree. When MENARD_STAGE1 is a
 * native driver built from this same source (`make check-fixed-point`
 * sets it to the stage1 binary), that driver's bitcode must match
 * stage0 byte for byte.
 *
 * Building stage1 is a full interpreted compile of src/mn.mnd. That
 * stays in the fixed-point gate, which already pays for it. This test
 * does not compile the compiler again.
 *
 * Programs that do not define `main`, and programs that call `spawn` /
 * `spawn-capture`, are outside this set. Stage0 is invoked through the
 * CLI so the clang triple probe runs. The programs themselves do not
 * start a child.
 */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import {
  opensslCflags,
  opensslLibs,
  runtimeInclude,
  runtimeThirdPartyInclude,
  runtimeLibSrcs,
} from "../helpers/runtime-link.ts";

const ROOT = join(import.meta.dir, "..", "..");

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

const stage1 = process.env.MENARD_STAGE1 ?? "";

/**
 * Programs outside the hermetic oracle dirs that must not be compared
 * interp↔native. Net/HTTP are native-only; the interpreter returns
 * Err(Unsupported) (CONC-10).
 */
export const ORACLE_EXCLUSIONS: { path: string; reason: string }[] = [
  { path: "tests/net/echo.mnd", reason: "native-only networking (CONC-10)" },
  { path: "tests/net/timeouts.mnd", reason: "native-only networking (CONC-10)" },
  { path: "tests/net/tls-verify.mnd", reason: "native-only TLS (CONC-03/10)" },
  { path: "tests/net/tls-reject.mnd", reason: "native-only TLS (CONC-03/10)" },
  { path: "tests/net/tls-stall.mnd", reason: "native-only TLS (CONC-03/10)" },
  { path: "tests/http/roundtrip.mnd", reason: "native-only networking (CONC-10)" },
  { path: "tests/http/hygiene.mnd", reason: "native-only networking (CONC-10)" },
  { path: "tests/http/unsupported.mnd", reason: "native-only networking (CONC-10)" },
];

function codeOf(rel: string): string {
  return readFileSync(join(ROOT, rel), "utf8")
    .split("\n")
    .map((line) => {
      const i = line.indexOf(";");
      return i < 0 ? line : line.slice(0, i);
    })
    .join("\n");
}

function hermeticPrograms(): string[] {
  const out: string[] = [];
  for (const dir of ["tests/corpus", "examples", "tests/semantic"]) {
    for (const name of readdirSync(join(ROOT, dir))) {
      if (!name.endsWith(".mnd")) continue;
      const rel = `${dir}/${name}`;
      const text = codeOf(rel);
      if (!/let main\(\) -> (Int|Unit)\b/.test(text)) continue;
      if (/\bspawn(?:-capture)?\(/.test(text)) continue;
      /* Cooperative concurrency is dual-host tested under tests/task|actor. */
      if (/import std\/(?:task|actor|sched)\b/.test(text)) continue;
      out.push(rel);
    }
  }
  return out.sort();
}

function cli(args: string[]): { status: number; stdout: string; stderr: string } {
  const r = spawnSync(process.execPath, ["run", "host/src/cli/menard.ts", ...args], {
    cwd: ROOT,
    encoding: "utf-8",
  });
  return { status: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

function compileRuntime(dir: string): { status: number; stderr: string; objs: string[] } {
  const r = spawnSync(
    clang!,
    [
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

describe.skipIf(clang === null)("hermetic corpus oracle", () => {
  test(
    stage1.length > 0
      ? "interpreter, stage0 bitcode, and stage1 bitcode agree"
      : "interpreter and stage0 bitcode agree",
    () => {
      const dir = mkdtempSync(join(tmpdir(), "menard-corpus-"));
      try {
        const runtime = compileRuntime(dir);
        expect(runtime.stderr).toBe("");
        expect(runtime.status).toBe(0);

        const failures: string[] = [];
        for (const rel of hermeticPrograms()) {
          const bc0 = join(dir, "bc0.bc");
          const bc1 = join(dir, "bc1.bc");
          const bin = join(dir, "prog");
          const stage0 = cli(["run", "src/mn.mnd", "--", "emit", rel, bc0]);
          if (stage0.status !== 0 || stage0.stderr !== "") {
            failures.push(`${rel}: stage0 emit failed\n${stage0.stderr}`);
            continue;
          }
          if (stage1.length > 0) {
            const stage1Emit = spawnSync(stage1, ["emit", rel, bc1], {
              cwd: ROOT,
              encoding: "utf-8",
            });
            if ((stage1Emit.status ?? 1) !== 0) {
              failures.push(`${rel}: stage1 emit failed\n${stage1Emit.stderr}`);
              continue;
            }
            const a = readFileSync(bc0);
            const b = readFileSync(bc1);
            if (Buffer.compare(a, b) !== 0) {
              failures.push(`${rel}: stage0 and stage1 bitcode differ`);
              continue;
            }
          }
          const link = spawnSync(
            clang!,
            [bc0, ...runtime.objs, "-lm", ...opensslLibs(), "-o", bin],
            {
              cwd: ROOT,
              encoding: "utf-8",
            },
          );
          if ((link.status ?? 1) !== 0) {
            failures.push(`${rel}: link failed\n${link.stderr}`);
            continue;
          }
          const interp = cli(["run", rel]);
          const ran = spawnSync(bin, [], {
            cwd: ROOT,
            encoding: "utf-8",
            env: { ...process.env, MENARD_HEAP_VERIFY: "1" },
          });
          const nativeOut = ran.stdout ?? "";
          const nativeErr = ran.stderr ?? "";
          const nativeStatus = ran.status ?? 1;
          if (nativeOut !== interp.stdout || nativeStatus !== interp.status) {
            failures.push(
              `${rel}: stdout/exit disagree\ninterp ${interp.status} ${JSON.stringify(interp.stdout)}\nnative ${nativeStatus} ${JSON.stringify(nativeOut)}\ninterp stderr ${JSON.stringify(interp.stderr)}\nnative stderr ${JSON.stringify(nativeErr)}`,
            );
          }
        }
        expect(failures).toEqual([]);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
    /* ~34 hermetic programs, each stage0-emitted by interpreting src/mn.mnd (~3s);
     * 120s was enough before tests/semantic joined the directory list. */
    300000,
  );
});

describe("oracle exclusion table (CONC-10)", () => {
  test("lists network programs with reasons and existing paths", () => {
    expect(ORACLE_EXCLUSIONS.length).toBeGreaterThan(0);
    for (const { path, reason } of ORACLE_EXCLUSIONS) {
      expect(reason.length).toBeGreaterThan(0);
      expect(existsSync(join(ROOT, path))).toBe(true);
      expect(hermeticPrograms()).not.toContain(path);
    }
  });
});
