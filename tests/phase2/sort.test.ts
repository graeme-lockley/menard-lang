/**
 * LIB-04: List.sort / List.sort-by edge cases, stability, and the exact
 * LANG-03 Float total order. Pins the interpreter's stdout so the corpus
 * oracle's interpreter↔native agreement cannot pass by both hosts being
 * wrong; tests/corpus/oracle.test.ts compares the native build too.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { run } from "../../host/src/interp/pipeline.ts";
import { createLiveHost } from "../../host/src/host/index.ts";

const ROOT = join(import.meta.dir, "../..");

const EXPECTED = [
  "[]",
  "[7]",
  "[1, 2]",
  "[1, 2, 3]",
  "[1, 2, 3]",
  "[4, 4, 4]",
  "[1, 2, 3]",
  "[]",
  "[7]",
  "[2, 1]",
  "[3, 2, 1]",
  "[3, 2, 1]",
  "[1, 2, 3]",
  "[(1, 0), (1, 1), (1, 2)]",
  "[(1, 1), (1, 3), (1, 5), (2, 0), (2, 2), (2, 4)]",
  "[-inf, -1.0, -0.0, 0.0, 1.0, inf, nan]",
  "",
].join("\n");

describe("LIB-04 sort corpus", () => {
  test("interpreter sort edge cases and exact Float order", () => {
    const path = join(ROOT, "tests/corpus/sort.mnd");
    const source = readFileSync(path);
    const stdout: Uint8Array[] = [];
    const stderr: Uint8Array[] = [];
    const host = createLiveHost({
      realFs: true,
      argv: [],
      stdout: { write: (b) => stdout.push(b) },
      stderr: { write: (b) => stderr.push(b) },
    });
    const r = run(source, { path, host });
    const dec = new TextDecoder();
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.exitCode ?? (r.value.tag === "int" ? Number(r.value.value) : 0)).toBe(0);
    expect(stderr.map((b) => dec.decode(b)).join("")).toBe("");
    expect(stdout.map((b) => dec.decode(b)).join("")).toBe(EXPECTED);
  });
});
