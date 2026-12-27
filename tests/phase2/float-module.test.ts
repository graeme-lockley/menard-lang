/**
 * LIB-01: std/float module surface — strict parsing, canonical text,
 * predicates, constants, total-order helpers, IEEE math, conversions, and
 * interpreter/native agreement on tests/corpus/float.mnd.
 */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { createHost, createLiveHost } from "../../host/src/host/index.ts";
import { run } from "../../host/src/interp/pipeline.ts";
import {
  opensslCflags,
  opensslLibs,
  runtimeInclude,
  runtimeThirdPartyInclude,
  runtimeLibSrcs,
} from "../helpers/runtime-link.ts";

const ROOT = join(import.meta.dir, "../..");
const PRELUDE = `import std/float as Float
import std/int as Int
import std/list as List
`;

type Row = { name: string; bits: string; text: string };

function loadVectors(): Row[] {
  return readFileSync(join(ROOT, "tests/vectors/float-text.jsonl"), "utf8")
    .trim()
    .split("\n")
    .filter((l) => l.length > 0)
    .map((l) => JSON.parse(l) as Row);
}

function evalSource(source: string): unknown {
  const r = run(source, { path: "float-module.mnd", host: createHost() });
  if (!r.ok) {
    const detail = r.kind === "diagnostics" ? JSON.stringify(r.diagnostics) : r.message;
    throw new Error(`interpreter failed: ${detail}`);
  }
  return r.value;
}

function truth(expr: string): void {
  expect(evalSource(PRELUDE + expr)).toEqual({ tag: "bool", value: true });
}

function quote(s: string): string {
  return JSON.stringify(s);
}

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

describe("std/float module (LIB-01)", () => {
  test("from-str rejects junk, accepts canonical forms and round-trips to-str", () => {
    const accepted: [string, string, string][] = [
      ["1.5", "Some(1.5)", "1.5"],
      ["-0.0", "Some(-0.0)", "-0.0"],
      ["0.0", "Some(0.0)", "0.0"],
      ["1e-2", "Some(0.01)", "0.01"],
      ["1E+2", "Some(1e+2)", "1e+2"],
      ["0001.50", "Some(1.5)", "1.5"],
      ["-1.25e1", "Some(-12.5)", "-12.5"],
      ["nan", "Some(nan)", "nan"],
      ["inf", "Some(inf)", "inf"],
      ["-inf", "Some(-inf)", "-inf"],
      ["-1e-999", "Some(-0.0)", "-0.0"],
    ];
    const checks: string[] = [];
    for (const [input, shown, text] of accepted) {
      const lit = quote(input);
      checks.push(
        `(show(Float.from-str(${lit})) == ${quote(shown)} && Float.to-str(Float.from-str(${lit}) ?? 123456.0) == ${quote(text)})`,
      );
    }
    const rejected = [
      "",
      " ",
      " 1.0",
      "1.0 ",
      "+1.0",
      "1.0x",
      ".5",
      "1.",
      "1e",
      "1e+",
      "-",
      "--1",
      "infinity",
      "NaN",
      "nan(0)",
      "inf ",
      "123",
      "1e999",
    ];
    for (const input of rejected) {
      checks.push(`show(Float.from-str(${quote(input)})) == "None"`);
    }
    truth(checks.join(" && "));
  });

  test("to-str is show and matches every LANG-02 vector", () => {
    const rows = loadVectors();
    const checks = rows.map((row) => {
      const lit = row.text;
      const text = quote(row.text);
      return `(Float.to-str(${lit}) == ${text} && show(${lit}) == ${text})`;
    });
    truth(checks.join(" && "));
  });

  test("predicates, constants and total-order helpers agree with compare", () => {
    const checks = [
      "Float.is-nan(nan)",
      "Float.is-nan(Float.nan())",
      "not(Float.is-nan(1.0))",
      "not(Float.is-nan(inf))",
      "Float.is-infinite(inf)",
      "Float.is-infinite(-inf)",
      "Float.is-infinite(Float.infinity())",
      "not(Float.is-infinite(1.0))",
      "not(Float.is-infinite(nan))",
      "Float.is-finite(1.0)",
      "not(Float.is-finite(nan))",
      "not(Float.is-finite(inf))",
      'show(Float.nan()) == "nan"',
      'show(Float.infinity()) == "inf"',
      'show(Float.epsilon()) == "2.220446049250313e-16"',
      'show(Float.min()) == "2.2250738585072014e-308"',
      'show(Float.max()) == "1.7976931348623157e+308"',
      "Float.epsilon() == 2.220446049250313e-16",
      "Float.min() == 2.2250738585072014e-308",
      "Float.max() == 1.7976931348623157e+308",
      "Float.min(4.0, 2.0, 3.0) == 2.0",
      "Float.max(4.0, 2.0, 3.0) == 4.0",
      "Float.min(4.0) == 4.0",
      "Float.max(4.0) == 4.0",
      "Float.min(nan, 1.0) == 1.0",
      "Float.is-nan(Float.max(nan, 1.0))",
      'Float.to-str(Float.min(-0.0, 0.0)) == "-0.0"',
      'Float.to-str(Float.max(0.0, -0.0)) == "0.0"',
      "Float.f<(Float.min(), Float.max())",
      "Float.f<(Float.min(), 1.0)",
      "Float.f<(Float.max(), inf)",
      "Float.f<(inf, nan)",
    ];
    const chain = ["-inf", "-2.0", "-0.0", "0.0", "1.0", "inf", "nan"];
    for (const a of chain) {
      for (const b of chain) {
        checks.push(
          `((Float.f<(${a}, ${b}) == (compare(${a}, ${b}) < 0)) && (Float.f<=(${a}, ${b}) == (compare(${a}, ${b}) <= 0)) && (Float.f>(${a}, ${b}) == (compare(${a}, ${b}) > 0)) && (Float.f>=(${a}, ${b}) == (compare(${a}, ${b}) >= 0)) && ((compare(${a}, ${b}) < 0) || (compare(${a}, ${b}) == 0) || (compare(${a}, ${b}) > 0)))`,
        );
      }
    }
    truth(checks.join(" && "));
  });

  test("IEEE math preserves -0.0, inf and nan", () => {
    const checks = [
      'Float.to-str(Float.sqrt(-0.0)) == "-0.0"',
      'Float.to-str(Float.floor(-0.0)) == "-0.0"',
      'Float.to-str(Float.ceil(-0.0)) == "-0.0"',
      'Float.to-str(Float.trunc(-0.0)) == "-0.0"',
      'Float.to-str(Float.round(-0.0)) == "-0.0"',
      "Float.sqrt(9.0) == 3.0",
      "Float.is-nan(Float.sqrt(-1.0))",
      "Float.is-nan(Float.sqrt(-inf))",
      "Float.is-nan(Float.sqrt(nan))",
      "Float.is-infinite(Float.sqrt(inf))",
      "Float.floor(2.9) == 2.0",
      "Float.floor(-2.1) == -3.0",
      "Float.is-infinite(Float.floor(-inf))",
      "Float.is-nan(Float.floor(nan))",
      "Float.ceil(2.1) == 3.0",
      "Float.ceil(-2.9) == -2.0",
      "Float.is-infinite(Float.ceil(inf))",
      "Float.is-nan(Float.ceil(nan))",
      "Float.round(2.5) == 3.0",
      "Float.round(-2.5) == -3.0",
      "Float.round(2.4) == 2.0",
      "Float.round(-2.4) == -2.0",
      "Float.is-infinite(Float.round(-inf))",
      "Float.is-nan(Float.round(nan))",
      "Float.trunc(2.9) == 2.0",
      "Float.trunc(-2.9) == -2.0",
      "Float.is-infinite(Float.trunc(inf))",
      "Float.is-nan(Float.trunc(nan))",
      'Float.to-str(Float.abs(-0.0)) == "0.0"',
      "Float.abs(-2.5) == 2.5",
      "Float.abs(-inf) == inf",
      "Float.is-nan(Float.abs(nan))",
    ];
    truth(checks.join(" && "));
  });

  test("Float.to-int truncates and returns None out of range; Int.to-float rounds", () => {
    const checks = [
      'show(Float.to-int(2.9)) == "Some(2)"',
      'show(Float.to-int(-2.9)) == "Some(-2)"',
      'show(Float.to-int(-0.0)) == "Some(0)"',
      'show(Float.to-int(-4611686018427387904.0)) == "Some(-4611686018427387904)"',
      'show(Float.to-int(4611686018427387904.0)) == "None"',
      'show(Float.to-int(-4611686018427388928.0)) == "None"',
      'show(Float.to-int(nan)) == "None"',
      'show(Float.to-int(inf)) == "None"',
      'show(Float.to-int(-inf)) == "None"',
      "Int.to-float(0) == 0.0",
      "Int.to-float(42) == 42.0",
      "Int.to-float(-7) == -7.0",
      "Int.to-float(9007199254740992) == 9007199254740992.0",
      'show(Int.to-float(9007199254740993)) == "9007199254740992.0"',
      'show(Int.to-float(-9007199254740993)) == "-9007199254740992.0"',
      'show(Int.to-float(9007199254740995)) == "9007199254740996.0"',
      'show(Int.to-float(4611686018427387903)) == "4611686018427388000.0"',
      'show(Int.to-float(-4611686018427387904)) == "-4611686018427388000.0"',
    ];
    truth(checks.join(" && "));
  });
});

describe.skipIf(clang === null)("std/float corpus", () => {
  test(
    "interpreter and native agree on std/float corpus",
    () => {
      const rel = "tests/corpus/float.mnd";
      const absPath = join(ROOT, rel);
      const dir = mkdtempSync(join(tmpdir(), "menard-float-corpus-"));
      try {
        const interpChunks: Uint8Array[] = [];
        const interpHost = createLiveHost({
          realFs: true,
          argv: [],
          stdout: { write: (b) => interpChunks.push(b) },
          stderr: { write: () => {} },
        });
        const interp = run(readFileSync(absPath), { path: absPath, host: interpHost });
        expect(interp.ok).toBe(true);
        if (!interp.ok) return;
        const interpOut = interpChunks.map((b) => new TextDecoder().decode(b)).join("");
        expect(interpOut).toContain("Some(1.5)\n");
        expect(interpOut).toContain("[-inf, -2.0, -0.0, 0.0, 1.0, inf, nan]\n");

        const sources = runtimeLibSrcs(ROOT);
        const objs = sources.map((src) => join(dir, basename(src).replace(/\.c$/, ".o")));
        const compile = spawnSync(
          clang!,
          [
            "-std=c11",
            "-D_DEFAULT_SOURCE",
            "-I",
            runtimeInclude(ROOT),
            "-I",
            runtimeThirdPartyInclude(ROOT),
            ...opensslCflags(),
            "-c",
            ...sources,
          ],
          { cwd: dir, encoding: "utf8" },
        );
        expect(compile.status).toBe(0);
        expect(compile.stderr).toBe("");

        const bcPath = join(dir, "float.bc");
        const stderrChunks: Uint8Array[] = [];
        const emitHost = createLiveHost({
          realFs: true,
          argv: ["emit", absPath, bcPath],
          stdout: { write: () => {} },
          stderr: { write: (b) => stderrChunks.push(b) },
        });
        const srcPath = join(ROOT, "src/mn.mnd");
        const emitted = run(readFileSync(srcPath), { path: srcPath, host: emitHost });
        const emitErr = stderrChunks.map((b) => new TextDecoder().decode(b)).join("");
        expect(emitErr).toBe("");
        expect(emitted.ok).toBe(true);
        if (!emitted.ok) return;
        expect(emitted.exitCode ?? 0).toBe(0);

        const bin = join(dir, "float");
        const link = spawnSync(
          clang!,
          [bcPath, ...objs, "-lm", ...opensslLibs(), "-o", bin],
          { cwd: ROOT, encoding: "utf8" },
        );
        expect(link.status).toBe(0);

        const ran = spawnSync(bin, [], {
          cwd: ROOT,
          encoding: "utf8",
          env: { ...process.env, MENARD_HEAP_VERIFY: "1" },
        });
        expect(ran.status).toBe(0);
        expect(ran.stderr).toBe("");
        expect(ran.stdout).toBe(interpOut);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
    180_000,
  );
});
