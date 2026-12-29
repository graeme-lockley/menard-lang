import { describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { auditTree, migrateSource } from "../../tools/cond-migrate.ts";
import { astEqual, readAll } from "../../host/src/reader/index.ts";
import { desugarAll } from "../../host/src/desugar/index.ts";
import { formatSource } from "../../host/src/fmt/format.ts";

const enc = new TextEncoder();
const dec = new TextDecoder();

function desugared(source: Uint8Array) {
  const r = readAll(source);
  expect(r.ok).toBe(true);
  if (!r.ok) throw new Error(r.error.message);
  const d = desugarAll(r.forms);
  expect(d.ok).toBe(true);
  if (!d.ok) throw new Error("desugar failed");
  return d.forms;
}

function expectSameAst(a: Uint8Array, b: Uint8Array): void {
  const left = desugared(a);
  const right = desugared(b);
  expect(left.length).toBe(right.length);
  for (let i = 0; i < left.length; i++) {
    expect(astEqual(left[i]!, right[i]!)).toBe(true);
  }
}

describe("cond migration", () => {
  test("reports nested if chains and skips inline ifs", () => {
    const root = mkdtempSync(join(tmpdir(), "cond-audit-"));
    mkdirSync(join(root, "src"), { recursive: true });
    mkdirSync(join(root, "tests/negative"), { recursive: true });
    writeFileSync(
      join(root, "src/a.mnd"),
      `let f(x: Int) -> Int =
  if (x < 0) -> -1 | if (x == 0) -> 0 | 1

let g(x: Int) -> Int =
  if (x < 0) -> -x | x

let h(x: Int) -> Int =
  if (x < 2) -> 1 | if (x < 4) -> 2 | if (x < 6) -> 3 | 4
`,
    );
    writeFileSync(
      join(root, "tests/negative/bad.mnd"),
      `let bad() -> Int = if (true) -> 1 | if (false) -> 2 | 3\n`,
    );
    writeFileSync(join(root, "tests/negative/unparseable.mnd"), "let x = (\n");

    const report = auditTree(root);
    expect(report.entries).toContainEqual({
      path: "src/a.mnd",
      line: 2,
      arms: 2,
      decision: "convert",
      reason: "nested-if-chain",
    });
    expect(report.entries).toContainEqual({
      path: "src/a.mnd",
      line: 8,
      arms: 3,
      decision: "convert",
      reason: "nested-if-chain",
    });
    expect(report.entries.some((e) => e.path === "src/a.mnd" && e.line === 5)).toBe(false);
    expect(report.inlineIfCount).toBe(1);
    expect(report.skippedFiles).toContainEqual({
      path: "tests/negative/bad.mnd",
      reason: "negative-fixture",
    });
    expect(report.skippedFiles).toContainEqual({
      path: "tests/negative/unparseable.mnd",
      reason: "negative-fixture",
    });
    expect(report.entries).toContainEqual({
      path: "tests/negative/bad.mnd",
      line: 1,
      arms: 2,
      decision: "skip",
      reason: "negative-fixture",
    });
    expect(
      report.parseFailures.some((f) => f.path === "tests/negative/unparseable.mnd"),
    ).toBe(true);
  });

  test("migration preserves comments, idempotence and desugared AST", () => {
    const source = enc.encode(
      `; leading café comment\nlet f(x: Int, y: Str) -> Str {\n  let a = 1\n\n  let out =\n    if ((x < 0)) ->\n      {\n        ; inside block é\n        let z = y\n        z\n      } |\n    ; between arms café\n    if (x == 0) -> "zero" |\n    if (y == "é") -> "accent" | ("other")\n\n  ; trailing comment\n  out\n}\n`,
    );
    const before = desugared(source);
    const migrated = migrateSource(source);
    expect(migrated.ok).toBe(true);
    if (!migrated.ok) return;
    expect(migrated.changed).toBe(true);
    const text = dec.decode(migrated.bytes);
    expect(text).toContain("cond\n");
    expect(text).toContain("; leading café comment");
    expect(text).toContain("; inside block é");
    expect(text).toContain("; between arms café");
    expect(text).toContain("; trailing comment");
    expect(text).toContain("| else -> \"other\"");
    expect(text).not.toContain("if (x < 0)");
    expect(text.endsWith("\n")).toBe(true);
    const after = desugared(migrated.bytes);
    expect(before.length).toBe(after.length);
    for (let i = 0; i < before.length; i++) {
      expect(astEqual(before[i]!, after[i]!)).toBe(true);
    }
    const again = migrateSource(migrated.bytes);
    expect(again.ok).toBe(true);
    if (!again.ok) return;
    expect(again.changed).toBe(false);
    expect(Buffer.from(again.bytes).equals(Buffer.from(migrated.bytes))).toBe(true);
    const formatted = formatSource(migrated.bytes);
    expect(formatted.ok).toBe(true);
    if (!formatted.ok) return;
    expect(formatted.changed).toBe(false);
  });

  test("restores historical single-arm cond with an explicit else", () => {
    const source = enc.encode(
      `if (true) ->\n  {\n    1\n    ()\n  }\n`,
    );
    const migrated = migrateSource(source);
    expect(migrated.ok).toBe(true);
    if (!migrated.ok) return;
    const text = dec.decode(migrated.bytes);
    expect(text).toContain("cond\n");
    expect(text).toContain("| true ->");
    expect(text).toContain("| else -> ()");
    expectSameAst(source, migrated.bytes);
    const again = migrateSource(migrated.bytes);
    expect(again.ok).toBe(true);
    if (!again.ok) return;
    expect(again.changed).toBe(false);
  });
});
