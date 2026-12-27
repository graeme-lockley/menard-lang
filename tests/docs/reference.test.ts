import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  checkLinks,
  expectCompiles,
  expectMainOutput,
  fences,
  headingSlugs,
  markdownLinks,
  section,
} from "./harness.ts";

const root = join(import.meta.dir, "..", "..");
const referencePath = join(root, "docs/reference.md");
const reference = readFileSync(referencePath, "utf8");
const agents = readFileSync(join(root, "AGENTS.md"), "utf8");
const spec = readFileSync(join(root, "docs/menard-spec.md"), "utf8");

describe("docs/reference.md snippets, tables and links", () => {
  test("every non-bash fenced block is marked menard or menard-fragment", () => {
    for (const [name, text] of [
      ["docs/reference.md", reference],
      ["AGENTS.md", agents],
    ] as const) {
      for (const block of fences(text)) {
        if (block.lang === "bash") continue;
        expect(["menard", "menard-fragment"]).toContain(block.lang);
        if (/\blet\s+main\b/.test(block.body)) {
          expect(block.lang).toBe("menard");
        }
      }
    }

    const blocks = fences(reference);
    expect(blocks.length).toBeGreaterThan(0);
    expect(blocks.some((b) => b.lang === "menard")).toBe(true);
    expect(blocks.some((b) => b.lang === "menard-fragment")).toBe(true);
  });

  test("every menard fence compiles", () => {
    const menard = fences(reference).filter((b) => b.lang === "menard");
    expect(menard.length).toBeGreaterThan(0);
    for (const block of menard) expectCompiles(block.body);
  });

  test("main programs print the documented output", () => {
    const menard = fences(reference).filter((b) => b.lang === "menard");
    const expectedMain = [
      {
        name: "reference example",
        marker: 'println(Int.from-str("42") ?? 0)',
        output: "42\n[2, 4, 6]\n",
      },
    ];
    const used = new Set<string>();
    let mainCount = 0;

    for (const block of menard) {
      if (!/\blet\s+main\b/.test(block.body)) continue;
      mainCount++;
      const expected = expectedMain.find((e) => block.body.includes(e.marker));
      expect(expected).toBeDefined();
      used.add(expected!.name);
      expectMainOutput(block.body, expected!.output);
    }

    expect(mainCount).toBe(expectedMain.length);
    for (const entry of expectedMain) expect(used.has(entry.name)).toBe(true);
  });

  test("special forms are complete against spec §2.5", () => {
    const specSection = section(spec, "### 2.5 ");
    const core = fences(specSection).find(
      (f) => f.body.includes("defn") && f.body.includes("defrec"),
    );
    expect(core).toBeDefined();
    const liveHeads = core!.body.split(/\s+/).filter(Boolean);
    expect(liveHeads).toContain("defer");
    expect(liveHeads).toContain("while");

    const refSection = section(reference, "## Special forms");
    const refFence = fences(refSection).find(
      (f) => f.lang === "menard-fragment" && f.body.includes("defn"),
    );
    expect(refFence).toBeDefined();
    const refHeads = refFence!.body.split(/\s+/).filter(Boolean);
    expect(new Set(refHeads).size).toBe(refHeads.length);
    expect([...refHeads].sort()).toEqual([...liveHeads].sort());
    expect(refHeads).toContain("defer");
    expect(refHeads).toContain("while");
    expect(refHeads).toContain("?");
    expect(refHeads).toContain("??");
    expect(refSection).toContain("`|>`");
  });

  test("the top 40 stdlib functions exist", () => {
    const rows = reference
      .split("\n")
      .map((line) => line.match(/^\|\s*`([A-Z][A-Za-z]+)\.([a-z][a-z0-9-]*)`\s*\|/))
      .filter((m): m is RegExpMatchArray => m !== null);
    expect(rows.length).toBe(40);
    const listed = rows.map((m) => `${m[1]}.${m[2]}`);
    expect(new Set(listed).size).toBe(40);

    const moduleFiles: Record<string, string> = {
      List: "list.mnd",
      String: "string.mnd",
      Int: "int.mnd",
      Maybe: "maybe.mnd",
      Result: "result.mnd",
      Map: "map.mnd",
    };
    const live = new Map<string, Set<string>>();
    for (const [mod, file] of Object.entries(moduleFiles)) {
      const src = readFileSync(join(root, "stdlib", file), "utf8");
      const names = new Set(
        [...src.matchAll(/^pub\s+let\s+([a-z][a-z0-9-]*)/gm)].map((m) => m[1]!),
      );
      live.set(mod, names);
    }

    for (const entry of listed) {
      const [mod, name] = entry.split(".") as [string, string];
      expect(live.get(mod)).toBeDefined();
      expect(live.get(mod)!.has(name)).toBe(true);
    }
    expect(live.get("Int")!.has("from-str")).toBe(true);
    expect(live.get("Int")!.has(["pa", "rse"].join(""))).toBe(false);
  });

  test("reference covers lexical, type, pattern and convention sections", () => {
    const slugs = headingSlugs(reference);
    for (const slug of [
      "lexical-rules",
      "type-syntax",
      "pattern-syntax",
      "conventions",
      "top-40-stdlib-functions",
      "error-codes",
    ]) {
      expect(slugs).toContain(slug);
    }

    const lexical = section(reference, "## Lexical rules");
    expect(lexical).toContain("`;`");
    expect(lexical).toContain("1 + 2");
    expect(lexical).toContain("1+2");
    expect(lexical).toContain("`?`");
    expect(lexical).toContain("`??`");

    const types = section(reference, "## Type syntax");
    for (const token of ["`List a`", "`Result a e`", "`Map k v`", "`a -> b`", "`alias`", "record Point[a]", "`extern`"]) {
      expect(types).toContain(token);
    }

    const patterns = section(reference, "## Pattern syntax");
    for (const token of ["`_`", "`| None ->`", "`| Some(v) ->`", "`Point { x }`", "`h :: t`", "`match`"]) {
      expect(patterns).toContain(token);
    }

    const conventions = section(reference, "## Conventions");
    for (const token of [
      "`|>`",
      "last argument",
      "E_TYPE_QUESTION_RETURN",
      "`??`",
      "discards",
      "`!`",
      "§2.15",
      "`defer expr`",
      "LIFO",
      "`panic`",
      "does not run",
    ]) {
      expect(conventions).toContain(token);
    }

    expect(reference).not.toContain(["Int", "parse"].join("."));
    expect(reference).not.toMatch(/\b(?:None|Red)\(\)/);
    expect(section(reference, "## Error codes")).toContain("`E_`");
    expect(section(reference, "## Error codes")).toContain("`W_`");
  });

  test("reference links resolve and point at the full docs", () => {
    checkLinks(referencePath, reference);
    const links = markdownLinks(reference).map((raw) => raw.split(/\s+/)[0]!);
    for (const doc of [
      "guide.md",
      "syntax.md",
      "menard-spec.md",
      "stdlib.md",
      "errors.md",
      "diagnostics.md",
      "formatting.md",
      "tooling.md",
      "decisions.md",
    ]) {
      expect(links).toContain(doc);
    }
  });

  test("reference is one page", () => {
    const lines = reference.split("\n");
    expect(lines.length).toBeGreaterThan(80);
    expect(lines.length).toBeLessThanOrEqual(220);
    expect(lines.filter((line) => /^# /.test(line)).length).toBe(1);
  });
});
