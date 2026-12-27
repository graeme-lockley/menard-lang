import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const decisions = read("docs/decisions.md");
const migration = read("docs/migration.md");

function section(md: string, startHeading: string): string {
  const start = md.indexOf(startHeading);
  expect(start).toBeGreaterThanOrEqual(0);
  const level = startHeading.match(/^#+/)![0].length;
  const rest = md.slice(start + startHeading.length);
  const next = rest.search(new RegExp(`\\n#{1,${level}} `));
  return md.slice(start, next >= 0 ? start + startHeading.length + next : md.length);
}

describe("LIB-09 decision and migration sync", () => {
  test("decisions entry and topic index record LIB-09", () => {
    expect(decisions).toContain(
      '<a id="d-2026-12-31-lib-09" name="d-2026-12-31-lib-09"></a>',
    );
    expect(decisions).toContain(
      "## 2026-12-31 — `list-dir` returns a sorted `List Str` in byte order (LIB-09)",
    );
    expect(decisions).toMatch(
      /^- \[2026-12-31 — `list-dir` returns a sorted `List Str` in byte order \(LIB-09\)\]\(#d-2026-12-31-lib-09\)$/m,
    );

    const entry = section(decisions, "## 2026-12-31 — ");
    expect(entry).toContain("**Status:** current");
    for (const heading of [
      "### The decision",
      "### Why",
      "### Rejected",
      "### Consequences",
    ]) {
      expect(entry).toContain(heading);
    }
    expect(entry).toContain("Result (List Str) IoError");
    expect(entry).toMatch(/canonical\s+byte order \(§2\.11\.O\)/);
    expect(entry).toMatch(/OS order/);
    expect(entry).toContain("migration.md#lib-09");
    expect(entry).toContain("newline");
    expect(entry).toMatch(/ABI trade-off/);
  });

  test("migration has Was, Is, Codemod, Edition", () => {
    expect(migration).toContain('<a id="lib-09" name="lib-09"></a>');
    const entry = section(migration, "## LIB-09 ");
    expect(entry).toContain("`list-dir` returns a sorted `List Str`");
    expect(entry).toContain("**Was.**");
    expect(entry).toContain("**Is.**");
    expect(entry).toContain("**Codemod.**");
    expect(entry).toContain("**Edition.**");
    expect(entry).toContain("Result (List Str) IoError");
    expect(entry).toContain("byte order");
    expect(entry).toContain("TOOL-12");
    expect(entry).toContain("2027");
  });
});
