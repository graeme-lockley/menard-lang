import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

const testCaller = read("stdlib/test.mnd");
const doctestCaller = read("src/test/doctest.mnd");
const docsCaller = read("src/tools/docs.mnd");

describe("LIB-09 callers", () => {
  test("tools docs scan exits 0 and callers no longer split list-dir", () => {
    const scan = spawnSync(
      process.execPath,
      ["run", "host/src/cli/menard.ts", "run", "src/tools/docs.mnd", "--", "stdlib"],
      { cwd: root, encoding: "utf-8" },
    );
    expect(scan.stderr).toBe("");
    expect(scan.status).toBe(0);
    expect(scan.stdout).toContain("name: list-dir\n");
    expect(scan.stdout).not.toContain("error: ");

    expect(testCaller).not.toContain("lines-of");
    expect(testCaller).not.toContain("split-acc");
    expect(testCaller).not.toMatch(/list-dir\([^)]*\),\s*0,\s*0/);

    expect(doctestCaller).not.toContain("split-names");
    expect(doctestCaller).not.toMatch(/list-dir\([^)]*\),\s*0,\s*0/);

    expect(docsCaller).toContain("split-keep");
    expect(docsCaller).not.toMatch(/(?:lines-of|split-names|split-keep)\(\s*list-dir/);
    expect(docsCaller).not.toMatch(/list-dir\([^)]*\),\s*0,\s*0/);

    for (const source of [testCaller, doctestCaller, docsCaller]) {
      expect(source).toContain("match (list-dir(dir))");
      expect(source).toMatch(/\| Err\(_\) ->/);
      expect(source).toMatch(/\| Ok\(names\) ->/);
    }

    expect(testCaller).toMatch(/\| Ok\(names\) -> walk-names\(dir, sort\(names\), acc\)/);
    expect(doctestCaller).toMatch(
      /\| Ok\(names\) -> walk-names\(dir, sort\(names\), failed, acc\)/,
    );
    expect(docsCaller).toMatch(/\| Err\(_\) -> Scan\("", false\)/);
    expect(docsCaller).toMatch(
      /\| Ok\(names\) -> scan-names\(dir, sort\(names\), Scan\("", true\)\)/,
    );
  });
});
