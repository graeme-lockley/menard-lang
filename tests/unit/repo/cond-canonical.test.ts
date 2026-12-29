import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { readAll } from "../../../host/src/reader/index.ts";
import type { Ast } from "../../../host/src/reader/index.ts";
import { desugarAll } from "../../../host/src/desugar/index.ts";

const root = join(import.meta.dir, "..", "..", "..");
const enc = new TextEncoder();
const dec = new TextDecoder();

function headName(ast: Ast): string | null {
  if (ast.tag !== "list" || ast.kind !== "paren" || ast.elems.length === 0) return null;
  const head = ast.elems[0]!;
  if (head.tag !== "sym") return null;
  return dec.decode(head.name);
}

function isParenList(ast: Ast | undefined): ast is Ast & { tag: "list"; kind: "paren" } {
  return ast !== undefined && ast.tag === "list" && ast.kind === "paren";
}

function isIf(ast: Ast | undefined): ast is Ast & { tag: "list"; kind: "paren" } {
  return isParenList(ast) && headName(ast) === "if" && ast.elems.length >= 4;
}

/** Local walk: outermost `if` whose else arm is another `if`. */
function findNestedIfChains(forms: Ast[]): Ast[] {
  const found: Ast[] = [];

  function visit(ast: Ast, chainContinuation: boolean): void {
    if (ast.tag !== "list") return;
    if (ast.kind === "bracket") {
      for (const e of ast.elems) visit(e, false);
      return;
    }
    if (headName(ast) === "cond") {
      for (let i = 1; i < ast.elems.length; i++) {
        const clause = ast.elems[i]!;
        if (isParenList(clause)) {
          for (const e of clause.elems) visit(e, false);
        } else {
          visit(clause, false);
        }
      }
      return;
    }
    if (isIf(ast)) {
      const elseArm = ast.elems[3]!;
      if (!chainContinuation && isIf(elseArm)) found.push(ast);
      visit(ast.elems[1]!, false);
      visit(ast.elems[2]!, false);
      visit(elseArm, chainContinuation || isIf(elseArm));
      return;
    }
    for (let i = 1; i < ast.elems.length; i++) visit(ast.elems[i]!, false);
  }

  for (const form of forms) visit(form, false);
  return found;
}

function walkMnd(dir: string, acc: string[]): void {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walkMnd(path, acc);
    else if (name.endsWith(".mnd")) acc.push(path);
  }
}

function walkFiles(dir: string, acc: string[]): void {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walkFiles(path, acc);
    else acc.push(path);
  }
}

function parseFile(path: string): { source: string; forms: Ast[] } {
  const bytes = new Uint8Array(readFileSync(path));
  const read = readAll(bytes);
  if (!read.ok) throw new Error(`${path}: parse failed: ${read.error.message}`);
  const desugared = desugarAll(read.forms);
  if (!desugared.ok) {
    throw new Error(
      `${path}: desugar failed: ${desugared.diagnostics.map((d) => d.message).join("; ")}`,
    );
  }
  return { source: dec.decode(bytes), forms: read.forms };
}

function countCond(forms: Ast[]): number {
  let count = 0;
  function visit(ast: Ast): void {
    if (ast.tag !== "list") return;
    if (headName(ast) === "cond") count++;
    for (const e of ast.elems) visit(e);
  }
  for (const form of forms) visit(form);
  return count;
}

describe("cond canonical guard", () => {
  test("no unconverted nested if chain remains in the repository", () => {
    const sample = readAll(
      enc.encode(
        "let f(x: Int) -> Int =\n  if (x < 0) -> -1 | if (x == 0) -> 0 | 1\n",
      ),
    );
    expect(sample.ok).toBe(true);
    if (!sample.ok) return;
    expect(findNestedIfChains(sample.forms)).toHaveLength(1);

    const inline = readAll(enc.encode("let g(x: Int) -> Int = if (x < 0) -> -x | x\n"));
    expect(inline.ok).toBe(true);
    if (!inline.ok) return;
    expect(findNestedIfChains(inline.forms)).toHaveLength(0);

    const files: string[] = [];
    for (const dir of ["src", "stdlib", "examples", "tests"]) {
      walkMnd(join(root, dir), files);
    }
    const failures: string[] = [];
    for (const path of files.sort()) {
      const rel = relative(root, path).split(sep).join("/");
      if (rel.startsWith("tests/negative/")) continue;
      const { forms } = parseFile(path);
      if (findNestedIfChains(forms).length > 0) failures.push(rel);
    }
    expect(failures).toEqual([]);
  });

  test("repo fixtures use cond", () => {
    const sc = parseFile(join(root, "examples/sc.mnd"));
    expect(countCond(sc.forms)).toBe(2);
    expect(sc.source).toContain("| input == \"\" -> []");
    expect(sc.source).toContain("| starts-with(\"//[\") ->");
    expect(sc.source).toContain("| starts-with(\"//\") ->");
    expect(sc.source).toContain("| else -> String.split-using([\",\", \"\\n\"], input)");
    expect(sc.source).toContain("| List.any(is-negative, numbers)");
    expect(sc.source).toContain("| else -> numbers |> List.sum() |> Ok()");
    expect(sc.source.split("\n").filter((l) => l.trimStart().startsWith(";"))).toEqual([
      "; The sum of the numbers in input. Commas and newlines separate them, or a",
      "; `//` header names the separators. A number above 1000 is left out. A token",
      "; that is not an integer is dropped by filter-map (Int.from-str returns",
      "; None), so it contributes nothing. A negative is not summed: the error is",
      "; every negative, in encounter order.",
      ";",
      "; @test add(\"\") => Ok(0)",
      "; @test add(\"1\") => Ok(1)",
      "; @test add(\"1,2\") => Ok(3)",
      "; @test add(\"1,abc,2\") => Ok(3)",
      "; @test add(\"1,2,3,4\") => Ok(10)",
      "; @test add(\"1\\n2,3\") => Ok(6)",
      "; @test add(\"//;\\n1;2\") => Ok(3)",
      "; @test add(\"//[***]\\n1***2***3\") => Ok(6)",
      "; @test add(\"//[**][%%]\\n1**2%%3\") => Ok(6)",
      "; @test add(\"-1,2,-3\") => Err([-1, -3])",
      "; @test add(\"2,1001,3\") => Ok(5)",
      "; @test add(\"1000,1\") => Ok(1001)",
    ]);

    const spec = parseFile(join(root, "tests/corpus/spec-examples.mnd"));
    expect(countCond(spec.forms)).toBe(1);
    expect(spec.source).toContain("| n < 0 -> \"negative\"");
    expect(spec.source).toContain("| n == 0 -> \"zero\"");
    expect(spec.source).toContain("| else -> \"positive\"");
    expect(spec.source.split("\n").filter((l) => l.trimStart().startsWith(";"))).toEqual([
      "; Spec examples — Phase 0 corpus (syntax only)",
      "; A type may mention itself. The name is registered before the payloads",
      "; are read, so one declaration is enough.",
    ]);

    const desugarOk = parseFile(join(root, "tests/phase2/fixtures/desugar-ok.mnd"));
    expect(countCond(desugarOk.forms)).toBe(1);
    expect(desugarOk.source).toContain("| true ->");
    expect(desugarOk.source).toContain("| else -> ()");
    expect(desugarOk.source.split("\n").filter((l) => l.trimStart().startsWith(";"))).toEqual([]);
  });

  test("inline if idioms stay if", () => {
    const specPath = join(root, "tests/corpus/spec-examples.mnd");
    const spec = parseFile(specPath);
    const start = spec.source.indexOf("let sum-to");
    const end = spec.source.indexOf("let tree-size");
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const sumTo = spec.source.slice(start, end);
    expect(sumTo).toContain("if (i > n) -> acc | recur(i + 1, acc + i)");
    expect(sumTo).not.toContain("cond");

    const negative = readFileSync(join(root, "tests/negative/bad-type-if-nonbool.mnd"), "utf8");
    expect(negative).toContain("if (1) -> 2 | 3");
  });

  test("the one-shot migration tool is not shipped", () => {
    const toolFiles: string[] = [];
    walkFiles(join(root, "tools"), toolFiles);
    for (const path of toolFiles) {
      expect(relative(root, path)).not.toMatch(/cond-migrate/);
    }
    const tempTests = readdirSync(join(root, "tests/tool"));
    expect(tempTests.some((name) => name.startsWith("cond-migrate"))).toBe(false);

    const fixCli = readFileSync(join(root, "host/src/cli/fix.ts"), "utf8");
    const rulesMatch = fixCli.match(/const KNOWN_RULES = new Set\(\[([^\]]*)\]\)/);
    expect(rulesMatch).not.toBeNull();
    const rules = [...rulesMatch![1]!.matchAll(/"([^"]+)"/g)].map((m) => m[1]!);
    expect(rules).toEqual(["nullary-ctor"]);
    expect(fixCli).not.toMatch(/cond-migrate|cond-migration|if-to-cond/i);

    const fixFiles: string[] = [];
    walkFiles(join(root, "host/src/fix"), fixFiles);
    for (const path of fixFiles) {
      expect(relative(root, path)).not.toMatch(/cond/i);
      const source = readFileSync(path, "utf8");
      expect(source).not.toMatch(/cond-migrate|cond-migration|if-to-cond/i);
    }
  });
});
