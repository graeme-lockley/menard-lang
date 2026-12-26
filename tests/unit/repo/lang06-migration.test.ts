import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");

function menardFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...menardFiles(full));
    else if (entry.name.endsWith(".mnd")) out.push(full);
  }
  return out.sort();
}

// A binary defaulting `?` is followed by a default value (`? 0`, `? 1`,
// `? fallback`, `? JsonNull`, ...). `??` is not matched.
const DEFAULTING_QUESTION = /(^|[^?])\?\s+(?:-?\d+\b|fallback\b|JsonNull\b)/gm;

describe("LANG-06 migration: no defaulting ? uses remain", () => {
  test("src/, stdlib/ and examples/ use ?? for defaults", () => {
    const files = ["src", "stdlib", "examples"].flatMap((dir) => menardFiles(join(root, dir)));
    expect(files.length).toBeGreaterThan(10);
    expect(files.map((f) => relative(root, f))).toContain("src/mn.mnd");

    const hits: string[] = [];
    for (const file of files) {
      const lines = readFileSync(file, "utf8").split("\n");
      lines.forEach((line, i) => {
        DEFAULTING_QUESTION.lastIndex = 0;
        if (DEFAULTING_QUESTION.test(line)) hits.push(`${relative(root, file)}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(hits).toEqual([]);
  });
});
