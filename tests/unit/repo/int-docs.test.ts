import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const intSource = read("stdlib/int.mnd");
const stdlib = read("docs/stdlib.md");
const guide = read("docs/guide.md");
const migration = read("docs/migration.md");
const decisions = read("docs/decisions.md");

function section(md: string, startHeading: string): string {
  const start = md.indexOf(startHeading);
  expect(start).toBeGreaterThanOrEqual(0);
  const level = startHeading.match(/^#+/)![0].length;
  const rest = md.slice(start + startHeading.length);
  const next = rest.search(new RegExp(`\\n#{1,${level}} `));
  return md.slice(start, next >= 0 ? start + startHeading.length + next : md.length);
}

const liveExports = [...intSource.matchAll(/^pub\s+let\s+([A-Za-z0-9_-]+)/gm)].map(
  (m) => m[1]!,
);
const stdlibInt = section(stdlib, "## Int");
const guideValues = section(guide, "## Values and functions");
const guideStrings = section(guide, "### Strings and characters");
const requiredStrings = ['""', '"-"', '"12x"', '"-12x"', '" 12"'];

describe("Int documentation sync (AC4)", () => {
  test("stdlib Int and guide sections mention every live std/int export and no removed parse", () => {
    expect(liveExports).toEqual(["from-str", "to-float", "pow", "from-str-base"]);
    for (const doc of [stdlibInt, guideStrings]) {
      for (const name of liveExports) expect(doc).toContain(name);
      expect(doc).not.toMatch(/`parse`|\bparse\s*\(/);
      expect(doc).not.toMatch(/Int\.parse|I\.parse/);
    }
    expect(guideValues).toContain("Int.pow");
  });

  test("both sections document the edge strings, leading plus, overflow and migration", () => {
    for (const doc of [stdlibInt, guideStrings]) {
      for (const s of requiredStrings) expect(doc).toContain(s);
      expect(doc).toContain("+12");
      expect(doc).toContain("overflow");
      expect(doc).toContain("migration.md#lib-08");
    }
    expect(stdlibInt).toContain("-4611686018427387904");
    expect(stdlibInt).toContain("4611686018427387903");
  });

  test("guide first program teaches filter-map(Int.from-str) and dropping invalid tokens", () => {
    const program = section(guide, "## A first program");
    expect(program).toContain("List.filter-map(Int.from-str");
    expect(program).toMatch(/dropped/);
    expect(program).not.toMatch(/Int\.parse|I\.parse/);
  });
});

describe("LIB-08 migration and decision (AC7)", () => {
  test("migration explains 0 becoming None, defaulting, and the codemod name", () => {
    const entry = section(migration, "## LIB-08 ");
    expect(entry).toContain("**Was.**");
    expect(entry).toContain("**Is.**");
    expect(entry).toContain("**Codemod.**");
    expect(entry).toContain("**Edition.**");
    expect(entry).toMatch(/`0`[\s\S]*None/);
    expect(entry).toContain("`None`, not `0`");
    expect(entry).toContain("?? 0");
    expect(entry).toContain("only where");
    expect(entry).toContain("filter-map");
    expect(entry).toContain("int-from-str");
    expect(entry).toContain("2027");
    expect(entry).toContain("0.6.0");
  });

  test("decisions records the dated LIB-08 entry and topic index bullet", () => {
    expect(decisions).toContain('id="d-2026-12-28-lib-08"');
    expect(decisions).toContain("## 2026-12-28 — ");
    expect(decisions).toContain("only integer parser (LIB-08)");
    expect(decisions).toMatch(/\[2026-12-28 —[^\]]*\(LIB-08\)\]\(#d-2026-12-28-lib-08\)/);
  });
});
