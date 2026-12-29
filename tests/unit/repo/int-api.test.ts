import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const intFile = readFileSync(join(root, "stdlib/int.mnd"), "utf8");

// Matches the removed parser spelling without putting that spelling in this
// file, so the repository scan can include its own source.
const REMOVED_CALL = /Int\.parse|I\.parse/;

const EXCLUDED_FILES = new Set(["docs/decisions.md", "docs/migration.md"]);
const SKIP_DIRS = new Set(["node_modules", "build", "dist", "target"]);

function isHistorical(rel: string): boolean {
  return rel.startsWith("docs/reviews/") || EXCLUDED_FILES.has(rel);
}

function liveFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) liveFiles(full, out);
      continue;
    }
    if (entry.isFile()) out.push(full);
  }
  return out;
}

function textOf(file: string): string | null {
  const bytes = readFileSync(file);
  if (bytes.includes(0)) return null;
  return bytes.toString("utf8");
}

describe("Int.from-str is the only integer parser (AC1)", () => {
  test("stdlib/int.mnd exports from-str, from-str-base, to-float and pow with the documented signatures", () => {
    const exports = [...intFile.matchAll(/^pub\s+let\s+([A-Za-z0-9_-]+)/gm)].map(
      (m) => m[1]!,
    );
    expect(exports).toEqual(["from-str", "to-float", "pow", "from-str-base"]);
    expect(intFile).toMatch(/pub\s+let\s+from-str\([^)]*\)\s*->\s*Maybe\s+Int\b/);
    expect(intFile).toMatch(/pub\s+let\s+to-float\([^)]*\)\s*->\s*Float\b/);
    expect(intFile).toMatch(/pub\s+let\s+pow\([^)]*\)\s*->\s*Int\b/);
    expect(intFile).toMatch(/pub\s+let\s+from-str-base\([^)]*\)\s*->\s*Maybe\s+Int\b/);
    expect(intFile).not.toMatch(/^pub\s+let\s+parse\b/m);
    expect(intFile).not.toMatch(/^let\s+parse-rest\b/m);
  });

  test("no live source, doc, test or example calls the removed parser", () => {
    const scanned: string[] = [];
    const hits: string[] = [];
    for (const file of liveFiles(root)) {
      const rel = relative(root, file).split("\\").join("/");
      if (isHistorical(rel)) continue;
      const text = textOf(file);
      if (text === null) continue;
      scanned.push(rel);
      text.split("\n").forEach((line, i) => {
        if (REMOVED_CALL.test(line)) hits.push(`${rel}:${i + 1}: ${line.trim()}`);
      });
    }

    expect(scanned.length).toBeGreaterThan(100);
    expect(scanned).toContain("README.md");
    expect(scanned).toContain("stdlib/int.mnd");
    expect(scanned).toContain("stdlib/http.mnd");
    expect(scanned).toContain("examples/sc.mnd");
    expect(scanned).not.toContain("docs/decisions.md");
    expect(scanned).not.toContain("docs/migration.md");
    expect(hits).toEqual([]);
  });

  test("the exported parser is shared Menard source, not a compiler dependency", () => {
    expect(intFile).toContain("let from-digit");
    expect(intFile).toContain("-461168601842738790");
    expect(intFile).toContain("461168601842738790");
    expect(intFile).not.toMatch(/^import\s+std\/int\b/m);
  });
});
