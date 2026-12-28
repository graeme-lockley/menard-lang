/**
 * TOOL-05 T6: documentation completeness check (`src/doc/check.mnd`).
 *
 * Exercises the shared scanner/model through the check probe: missing doc
 * comments, missing @test lines, missing catalogue rows, signature drift,
 * stale catalogue rows and project modules, plus the clean repository tree.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";

const ROOT = join(import.meta.dir, "../..");
const HOST = join(ROOT, "host/src/cli/menard.ts");
const PROBE = join(ROOT, "tests/tool/doc-check-probe.mnd");

const SOURCE = `; Widget module.
; @module std/widget
; @stable

; A widget.
pub record Widget {
  value: Int
}

; Add one.
; @test add(1) => 2
pub let add(x: Int) -> Int = x + 1
`;

const APP = `; App module.
; @module app
; @stable

; Start the app.
; @test main() => 0
pub let main() -> Int = 0
`;

const CATALOGUE = `# Standard library

## Widget

| Name | Signature | Summary |
| --- | --- | --- |
| \`Widget\` | \`record Widget { value: Int }\` | A widget. |
| \`add(x)\` | \`add(x: Int) -> Int\` | Add one. |
`;

const FILES: Record<string, string> = {
  "stdlib/widget.mnd": SOURCE,
  "app.mnd": APP,
  "docs/stdlib.md": CATALOGUE,
};

const tempDirs: string[] = [];

function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

function writeFixture(overrides: Record<string, string | null> = {}): string {
  const files: Record<string, string | null> = { ...FILES, ...overrides };
  const base = tempDir("menard-doc-check-");
  for (const [rel, content] of Object.entries(files)) {
    if (content === null) continue;
    const path = join(base, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  return base;
}

type CheckResult = { ok: boolean; checked: number; errors: string[] };

function runCheck(base: string, docRel = "docs/stdlib.md"): CheckResult {
  const r = spawnSync("bun", [HOST, "run", PROBE, "--", base, docRel], {
    cwd: ROOT,
    encoding: "utf-8",
    timeout: 60_000,
  });
  expect(r.status, r.stderr).toBe(0);
  return JSON.parse(r.stdout) as CheckResult;
}

function lineOf(content: string, needle: string): number {
  const lines = content.split("\n");
  const index = lines.findIndex((line) => line.includes(needle));
  expect(index, needle).toBeGreaterThanOrEqual(0);
  return index + 1;
}

function tree(root: string): string[] {
  const out: string[] = [];
  function walk(dir: string): void {
    for (const name of readdirSync(dir).sort()) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else out.push(relative(root, full).split("\\").join("/"));
    }
  }
  walk(root);
  return out;
}

describe("documentation completeness check", () => {
  test("clean fixture passes with a count and writes nothing", () => {
    const base = writeFixture();
    const before = tree(base);
    const result = runCheck(base);
    expect(result).toEqual({ ok: true, checked: 3, errors: [] });
    expect(tree(base)).toEqual(before);
    expect(runCheck(base)).toEqual(result);
  });

  test("reports a public declaration with no doc comment", () => {
    const base = writeFixture({
      "stdlib/widget.mnd": SOURCE.replace("; Add one.\n", ""),
    });
    const result = runCheck(base);
    expect(result.ok).toBe(false);
    expect(result.errors).toEqual([
      `error: stdlib/widget.mnd:${lineOf(SOURCE.replace("; Add one.\n", ""), "pub let add")}: missing doc comment for pub let add`,
    ]);
  });

  test("reports a public let with no @test line", () => {
    const source = SOURCE.replace("; @test add(1) => 2\n", "");
    const base = writeFixture({ "stdlib/widget.mnd": source });
    const result = runCheck(base);
    expect(result.ok).toBe(false);
    expect(result.errors).toEqual([
      `error: stdlib/widget.mnd:${lineOf(source, "pub let add")}: missing @test for pub let add`,
    ]);
  });

  test("reports a missing docs/stdlib.md row", () => {
    const base = writeFixture({
      "docs/stdlib.md": CATALOGUE.split("\n")
        .filter((line) => !line.includes("add(x)"))
        .join("\n"),
    });
    const result = runCheck(base);
    expect(result.ok).toBe(false);
    expect(result.errors).toEqual([
      `error: stdlib/widget.mnd:${lineOf(SOURCE, "pub let add")}: missing docs/stdlib.md row for pub let add`,
    ]);
  });

  test("reports signature drift against docs/stdlib.md", () => {
    const catalogue = CATALOGUE.replace(
      "`add(x: Int) -> Int`",
      "`add(x: Int, y: Int) -> Int`",
    );
    const base = writeFixture({ "docs/stdlib.md": catalogue });
    const result = runCheck(base);
    expect(result.ok).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain(
      `error: stdlib/widget.mnd:${lineOf(SOURCE, "pub let add")}: signature drift for pub let add`,
    );
    expect(result.errors[0]).toContain("add(x: Int, y: Int) -> Int");
    expect(result.errors[0]).toContain("add(x: Int) -> Int");
    expect(result.errors[0]).toContain(
      `docs/stdlib.md:${lineOf(catalogue, "add(x: Int, y: Int) -> Int")}`,
    );
  });

  test("reports a stale catalogue signature with the docs line", () => {
    const source = `; Widget module.
; @module std/widget
; @stable

; A widget.
pub record Widget {
  value: Int
}
`;
    const base = writeFixture({ "stdlib/widget.mnd": source });
    const result = runCheck(base);
    expect(result.ok).toBe(false);
    expect(result.errors).toEqual([
      `error: docs/stdlib.md:${lineOf(CATALOGUE, "add(x: Int) -> Int")}: stale signature in docs/stdlib.md for Widget: add(x: Int) -> Int`,
    ]);
  });

  test("reports a missing catalogue file when stdlib has public declarations", () => {
    const base = writeFixture({ "docs/stdlib.md": null });
    const result = runCheck(base);
    expect(result.ok).toBe(false);
    expect(result.errors).toEqual([
      "error: docs/stdlib.md:1: cannot read docs/stdlib.md",
    ]);
  });

  test("checks current-project modules for comments and @test lines", () => {
    const app = APP.replace("; @test main() => 0\n", "");
    const base = writeFixture({ "app.mnd": app });
    const result = runCheck(base);
    expect(result.ok).toBe(false);
    expect(result.errors).toEqual([
      `error: app.mnd:${lineOf(app, "pub let main")}: missing @test for pub let main`,
    ]);
  });

  test("clean repository tree passes", () => {
    const result = runCheck(ROOT);
    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.checked).toBeGreaterThanOrEqual(449);
  }, 180_000);
});
