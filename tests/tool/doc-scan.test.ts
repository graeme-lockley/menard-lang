/**
 * TOOL-05 T1: shared doc-comment scanner (`src/doc/scan.mnd`).
 *
 * The scanner is the single source of truth for module headers, declaration
 * kinds/signatures/spans, doc summaries, doctests, imports and diagnostics
 * shared by `src/tools/docs.mnd`, `mn doc`, and `mn doc --check`.
 */
import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = join(import.meta.dir, "../..");
const HOST = join(ROOT, "host/src/cli/menard.ts");
const PROBE = join(ROOT, "tests/tool/doc-scan-probe.mnd");

type Decl = {
  module: string;
  name: string;
  kind: string;
  signature: string;
  docs: string[];
  summary: string;
  tests: string[];
  exported: boolean;
  strict: boolean;
  line: number;
  "end-line": number;
};

type ImportRec = {
  spec: string;
  alias: string;
  reexport: boolean;
  names: string[];
  line: number;
};

type Scanned = {
  path: string;
  module: string;
  tier: string;
  summary: string;
  header: string[];
  decls: Decl[];
  imports: ImportRec[];
  errors: { line: number; message: string }[];
};

function scan(source: string): Scanned {
  const dir = mkdtempSync(join(tmpdir(), "menard-doc-scan-"));
  const path = join(dir, "fixture.mnd");
  writeFileSync(path, source);
  const r = spawnSync("bun", [HOST, "run", PROBE, "--", path], {
    cwd: ROOT,
    encoding: "utf-8",
    timeout: 60_000,
  });
  expect(r.status, r.stderr).toBe(0);
  return JSON.parse(r.stdout) as Scanned;
}

const SAMPLE = `; Sample module.
; @module demo/sample
; @stable
pub import std/io (IoError)
import std/list as List

; Sum two numbers.
; @test add(1, 2) => 3
pub let add(a: Int, b: Int) -> Int =
  a + b

; A point record.
; @test Point(1, 2)
pub record Point {
  x: Int
  y: Int
}

; A color.
pub type Color =
  | Red
  | Blue

; A scope alias.
pub alias Scope = Ref (List Int)

; Native binding.
; @test-native listen(0)
pub runtime listen(port: Int) -> Int

; Hidden helper.
let hidden() -> Int = 1
`;

describe("doc scanner", () => {
  test("extracts module headers, tiers, imports and re-exports", () => {
    const m = scan(SAMPLE);
    expect(m.module).toBe("demo/sample");
    expect(m.tier).toBe("@stable");
    expect(m.summary).toBe("Sample module.");
    expect(m.header).toEqual(["Sample module.", "@module demo/sample", "@stable"]);
    expect(m.imports).toEqual([
      { spec: "std/io", alias: "", reexport: true, names: ["IoError"], line: 4 },
      { spec: "std/list", alias: "List", reexport: false, names: [], line: 5 },
    ]);
    expect(m.errors).toEqual([]);
  });

  test("covers all published declaration kinds and canonical signatures", () => {
    const m = scan(SAMPLE);
    expect(m.decls.map((d) => [d.name, d.kind, d.exported, d.module])).toEqual([
      ["add", "let", true, "demo/sample"],
      ["Point", "record", true, "demo/sample"],
      ["Color", "type", true, "demo/sample"],
      ["Scope", "alias", true, "demo/sample"],
      ["listen", "runtime", true, "demo/sample"],
      ["hidden", "let", false, "demo/sample"],
    ]);
    expect(m.decls.map((d) => d.signature)).toEqual([
      "add(a: Int, b: Int) -> Int",
      "record Point { x: Int, y: Int }",
      "type Color = Red | Blue",
      "alias Scope = Ref (List Int)",
      "listen(port: Int) -> Int",
      "hidden() -> Int",
    ]);
    expect(m.decls[0]!.docs).toEqual(["Sum two numbers.", "@test add(1, 2) => 3"]);
    expect(m.decls[0]!.summary).toBe("Sum two numbers.");
    expect(m.decls[0]!.tests).toEqual(["@test add(1, 2) => 3"]);
    expect(m.decls[4]!.tests).toEqual(["@test-native listen(0)"]);
  });

  test("records source line spans across multiline bodies and forms", () => {
    const m = scan(SAMPLE);
    expect(m.decls.map((d) => [d.name, d.line, d["end-line"]])).toEqual([
      ["add", 9, 10],
      ["Point", 14, 17],
      ["Color", 20, 22],
      ["Scope", 25, 25],
      ["listen", 29, 29],
      ["hidden", 32, 32],
    ]);
  });

  test("a blank line breaks the doc comment and missing docs are reported", () => {
    const m = scan(`; Detached doc.

pub let detached() -> Int = 1

; Summary only.
pub let no-test() -> Int = 2

; Private summary.
; @test hidden() => 3
let hidden() -> Int = 3
`);
    expect(m.decls.map((d) => [d.name, d.docs, d.summary, d.tests])).toEqual([
      ["detached", [], "", []],
      ["no-test", ["Summary only."], "Summary only.", []],
      ["hidden", ["Private summary.", "@test hidden() => 3"], "Private summary.", ["@test hidden() => 3"]],
    ]);
    expect(m.errors).toEqual([
      { line: 3, message: "error:  detached has no summary" },
      { line: 6, message: "error:  no-test has no @test" },
    ]);
  });

  test("missing summary on a private defn is reported", () => {
    const m = scan(`let undocumented() -> Int = 1\n`);
    expect(m.errors).toEqual([
      { line: 1, message: "error:  undocumented has no summary" },
    ]);
  });

  test("reads module header metadata from leading comments", () => {
    const m = scan(`; Module summary prose.
; @module demo/doc
; @experimental
; @test probe() => 1
pub let probe() -> Int = 1
`);
    expect(m.module).toBe("demo/doc");
    expect(m.tier).toBe("@experimental");
    expect(m.summary).toBe("Module summary prose.");
    expect(m.decls).toHaveLength(1);
  });

  test("missing file yields a single scan error", () => {
    const dir = mkdtempSync(join(tmpdir(), "menard-doc-scan-"));
    const missing = join(dir, "absent.mnd");
    const r = spawnSync("bun", [HOST, "run", PROBE, "--", missing], {
      cwd: ROOT,
      encoding: "utf-8",
      timeout: 60_000,
    });
    expect(r.status, r.stderr).toBe(0);
    const m = JSON.parse(r.stdout) as Scanned;
    expect(m.decls).toEqual([]);
    expect(m.errors).toEqual([{ line: 1, message: `error: cannot read ${missing}` }]);
  });
});
