/**
 * TOOL-05 T7: `make docs-check` runs `mn doc --check` through the host
 * interpreter before the docs test suite, so CI's host job needs no `./mn`.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const ROOT = join(import.meta.dir, "../..");
const HOST = join(ROOT, "host/src/cli/menard.ts");
const MN_SOURCE = join(ROOT, "src/mn.mnd");
const DOC_CHECK = "bun run host/src/cli/menard.ts run src/mn.mnd -- doc --check";

const tempDirs: string[] = [];

function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

function fixture(source: string): string {
  const base = tempDir("menard-doc-check-cli-");
  const files: Record<string, string> = {
    "stdlib/widget.mnd": source,
    "docs/stdlib.md": `## Widget

| Name | Signature | Summary |
| --- | --- | --- |
| \`add(x)\` | \`add(x: Int) -> Int\` | Add one. |
`,
  };
  for (const [rel, content] of Object.entries(files)) {
    const path = join(base, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  return base;
}

function runHostDocCheck(cwd: string) {
  return spawnSync(
    process.execPath,
    ["run", HOST, "run", MN_SOURCE, "--", "doc", "--check"],
    { cwd, encoding: "utf-8", timeout: 120_000 },
  );
}

const CLEAN = `; Widget module.
; @module std/widget
; @stable

; Add one.
; @test add(1) => 2
pub let add(x: Int) -> Int = x + 1
`;

describe("docs-check recipe", () => {
  test("Makefile docs-check invokes mn doc --check through the host interpreter", () => {
    const makefile = readFileSync(join(ROOT, "Makefile"), "utf-8");
    const start = makefile.indexOf("docs-check:\n");
    expect(start).toBeGreaterThanOrEqual(0);
    const recipe = makefile.slice(start).split("\n").slice(1);
    const lines: string[] = [];
    for (const line of recipe) {
      if (line.startsWith("\t")) lines.push(line.slice(1));
      else break;
    }
    expect(lines).toContain(DOC_CHECK);
    expect(lines.some((line) => line.includes("bun test") && line.includes("../tests/docs"))).toBe(true);

    const dry = spawnSync("make", ["-n", "docs-check"], {
      cwd: ROOT,
      encoding: "utf-8",
      timeout: 30_000,
    });
    expect(dry.status, dry.stderr).toBe(0);
    expect(dry.stdout).toContain(DOC_CHECK);
  });

  test("host-interpreter mn doc --check passes on the repository tree", () => {
    const r = spawnSync(
      process.execPath,
      ["run", HOST, "run", "src/mn.mnd", "--", "doc", "--check"],
      { cwd: ROOT, encoding: "utf-8", timeout: 120_000 },
    );
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout).toMatch(/^checked \d+ public declarations\n$/);
    expect(r.stderr).toBe("");
  }, 180_000);

  test("host-interpreter mn doc --check fails on a missing doc comment or row", () => {
    const missingComment = runHostDocCheck(
      fixture(CLEAN.replace("; Add one.\n", "")),
    );
    expect(missingComment.status).toBe(1);
    expect(missingComment.stdout).toBe("");
    expect(missingComment.stderr).toContain("missing doc comment for pub let add");

    const missingRowBase = fixture(CLEAN);
    writeFileSync(join(missingRowBase, "docs/stdlib.md"), "# Standard library\n");
    const missingRow = runHostDocCheck(missingRowBase);
    expect(missingRow.status).toBe(1);
    expect(missingRow.stderr).toContain("missing docs/stdlib.md row for pub let add");

    const pass = runHostDocCheck(fixture(CLEAN));
    expect(pass.status, pass.stderr).toBe(0);
    expect(pass.stdout).toBe("checked 1 public declarations\n");
  }, 180_000);
});
