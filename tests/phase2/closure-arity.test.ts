/**
 * LANG-08 — the closure arity limit through `src/mn.mnd check`, the host
 * inter path (`run`, which diagnoses before evaluating), and the existing
 * exactly-eight oracle boundary.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { run } from "../../host/src/interp/pipeline.ts";
import { createLiveHost } from "../../host/src/host/index.ts";

const ROOT = join(import.meta.dir, "../..");
const CODE = "E_TYPE_CLOSURE_ARITY";
const MESSAGE = "closure application supports at most 8 arguments";

function abs(relPath: string): string {
  return join(ROOT, relPath);
}

type RunOut = { exitCode: number; stdout: string; stderr: string };

function runMenard(argv: string[]): RunOut {
  const entryPath = abs("src/mn.mnd");
  const source = readFileSync(entryPath);
  const stdoutChunks: Uint8Array[] = [];
  const stderrChunks: Uint8Array[] = [];
  const host = createLiveHost({
    realFs: true,
    argv,
    stdout: { write: (b: Uint8Array) => stdoutChunks.push(b) },
    stderr: { write: (b: Uint8Array) => stderrChunks.push(b) },
  });
  const dec = new TextDecoder();
  const r = run(source, { path: entryPath, host });
  const stdout = stdoutChunks.map((b) => dec.decode(b)).join("");
  const stderr = stderrChunks.map((b) => dec.decode(b)).join("");
  if (r.ok) return { exitCode: r.exitCode ?? 0, stdout, stderr };
  if (r.kind === "diagnostics") {
    const msg = r.diagnostics.map((d) => `${d.code}: ${d.message}`).join("\n");
    return { exitCode: 2, stdout, stderr: stderr + "\n[diagnostics]\n" + msg };
  }
  return { exitCode: 2, stdout, stderr: stderr + "\n[panic] " + r.message };
}

const fixtures = [
  { rel: "tests/negative/closure-arity-params.mnd", count: 2 },
  { rel: "tests/negative/closure-arity-call.mnd", count: 1 },
];

describe("LANG-08 src/mn.mnd check and host inter path", () => {
  test("src/mn.mnd check rejects both negative fixtures with E_TYPE_CLOSURE_ARITY", () => {
    for (const { rel, count } of fixtures) {
      const out = runMenard(["check", abs(rel)]);
      expect(out.exitCode).toBe(1);
      expect(out.stderr).toContain(`[${CODE}]`);
      expect(out.stderr).toContain(MESSAGE);
      expect(out.stderr).not.toContain("[E_TYPE_ARITY]");
      expect(out.stderr.match(/\[E_TYPE_CLOSURE_ARITY\]/g)?.length ?? 0).toBe(count);
    }
  }, 120_000);

  test("host inter path rejects both fixtures before evaluation", () => {
    for (const { rel, count } of fixtures) {
      const path = abs(rel);
      const source = readFileSync(path);
      const host = createLiveHost({ realFs: true, argv: [] });
      const r = run(source, { path, host });
      expect(r.ok).toBe(false);
      if (!r.ok && r.kind === "diagnostics") {
        const closure = r.diagnostics.filter((d) => d.code === CODE);
        expect(closure).toHaveLength(count);
        expect(closure.every((d) => d.message === MESSAGE)).toBe(true);
        expect(r.diagnostics.some((d) => d.code === "E_TYPE_ARITY")).toBe(false);
      } else {
        throw new Error(`expected diagnostics for ${rel}, got ${JSON.stringify(r)}`);
      }
    }
  });

  test("src/mn.mnd check accepts the existing eight-argument closure oracle", () => {
    const out = runMenard(["check", abs("tests/phase2/oracle/ret-closure-apply8.mnd")]);
    expect(out.exitCode).toBe(0);
    expect(out.stderr).toBe("");
  }, 120_000);

  test("host inter path evaluates the eight-argument closure oracle", () => {
    const path = abs("tests/phase2/oracle/ret-closure-apply8.mnd");
    const source = readFileSync(path);
    const host = createLiveHost({ realFs: true, argv: [] });
    const r = run(source, { path, host });
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(41n);
    else throw new Error(`expected Int 41, got ${JSON.stringify(r)}`);
  });
});
