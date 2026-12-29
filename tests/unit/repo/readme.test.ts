import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { diagnose, run } from "../../../host/src/interp/index.ts";
import { createHost, createVirtualFs } from "../../../host/src/host/index.ts";

const root = join(import.meta.dir, "..", "..", "..");
const readme = readFileSync(join(root, "README.md"), "utf8");

function firstFencedBlock(md: string): string {
  const match = md.match(/```[^\n]*\n([\s\S]*?)```/);
  expect(match).not.toBeNull();
  return match![1]!;
}

const block = firstFencedBlock(readme);
const prose = readme.slice(readme.indexOf("```", readme.indexOf("```") + 3) + 3);
const REMOVED_PARSER = /Int\.parse|I\.parse/;

describe("README first example (AC2)", () => {
  test("uses filter-map with Int.from-str instead of a defaulting parser", () => {
    expect(block).toContain("List.filter-map(Int.from-str");
    expect(block).not.toMatch(/\?\?\s*0/);
    expect(block).not.toMatch(REMOVED_PARSER);
    expect(prose).toMatch(/not integers|invalid/i);
    expect(prose).toMatch(/dropped|drop|discarded|discard/i);
    expect(prose).toContain("List.filter-map(Int.from-str");
    expect(prose).toContain("Int.from-str(token) ?? 0");
    expect(prose).toContain("??");
    expect(prose).toMatch(/only where|default|become zero/i);
  });

  test("typechecks against the live stdlib", () => {
    const source = `${block}\nlet main() -> Int {\n  println(add("1,abc,1001,2"))\n  0\n}\n`;
    const host = createHost({ fs: createVirtualFs({ "/readme.mnd": source }), argv: [] });
    expect(diagnose(source, { path: "/readme.mnd", host })).toEqual([]);
  });

  test('add("1,abc,1001,2") returns 3 with the invalid token dropped', () => {
    const source = `${block}\nlet main() -> Int {\n  println(add("1,abc,1001,2"))\n  0\n}\n`;
    const host = createHost({
      fs: createVirtualFs({ "/readme.mnd": source }),
      argv: [],
      stdout: [],
    });
    const result = run(source, { path: "/readme.mnd", host });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const out = host.stdout.map((b) => new TextDecoder().decode(b)).join("").trim();
    expect(out).toBe("3");
  });
});

