import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

const setSource = read("stdlib/set.mnd");
const docsStdlib = read("docs/stdlib.md");
const guide = read("docs/guide.md");
const spec = read("docs/menard-spec.md");
const example = read("examples/set.mnd");
const examplesReadme = read("examples/README.md");

function section(md: string, startHeading: string): string {
  const start = md.indexOf(startHeading);
  expect(start).toBeGreaterThanOrEqual(0);
  const level = startHeading.match(/^#+/)![0].length;
  const rest = md.slice(start + startHeading.length);
  const next = rest.search(new RegExp(`\\n#{1,${level}} `));
  return md.slice(start, next >= 0 ? start + startHeading.length + next : md.length);
}

function docCommentBefore(source: string, declaration: string): string {
  const at = source.indexOf(declaration);
  expect(at).toBeGreaterThanOrEqual(0);
  const lines = source.slice(0, at).split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  const comment: string[] = [];
  while (lines.length > 0 && lines[lines.length - 1]!.startsWith(";")) {
    comment.unshift(lines.pop()!);
  }
  return comment.join("\n");
}

const expectedExports = [
  "empty",
  "singleton",
  "insert",
  "remove",
  "member",
  "size",
  "is-empty",
  "union",
  "intersection",
  "difference",
  "is-subset",
  "to-list",
  "from-list",
  "filter",
  "fold",
  "map",
  "foldr",
  "partition",
];

const liveExports = [
  ...setSource.matchAll(/^pub\s+let\s+([^\s(\[]+)/gm),
].map((m) => m[1]!);

describe("LIB-02 documentation sync", () => {
  test("stdlib/set.mnd declares a nominal Set over Map a Unit", () => {
    expect(setSource).toContain("; @module std/set");
    expect(setSource).toMatch(
      /pub record Set\[a\] \{\s*entries: Map a Unit\s*\}/,
    );
    expect(setSource).not.toMatch(/^pub alias Set\b/m);
    expect(setSource).not.toMatch(/^extern\b/m);
    expect(setSource).not.toMatch(/\bruntime\b/);
  });

  test("every pub let has a doc comment, @test lines, and a collection-last signature", () => {
    expect(liveExports).toEqual(expectedExports);
    for (const name of liveExports) {
      const declaration = `pub let ${name}`;
      const at = setSource.indexOf(declaration);
      expect(at).toBeGreaterThanOrEqual(0);
      const doc = docCommentBefore(setSource, declaration);
      expect(doc).toContain("; @test");
      const line = setSource
        .slice(at)
        .split("\n")
        .find((l) => l.includes("->"))!;
      const params = line.match(/^pub let [^(]+\(([^)]*)\)/)![1]!;
      const parts = params.trim() === "" ? [] : params.split(",").map((p) => p.trim());
      if (parts.some((p) => p.includes("Set "))) {
        expect(parts[parts.length - 1]).toContain("Set ");
      }
    }
  });

  test("docs/stdlib.md Set section lists live exports, representation, show, and to-list", () => {
    const setSection = section(docsStdlib, "## Set");
    for (const name of liveExports) {
      expect(setSection).toContain(`\`${name}`);
    }
    expect(setSection).toContain("nominal record");
    expect(setSection).toContain("Map a Unit");
    expect(setSection).toContain("entries");
    expect(setSection).toContain("language `compare`");
    expect(setSection).toContain('Set({"a" => ()})');
    expect(setSection).toContain("to-list");
    expect(setSection).toContain("For a plain `List a`, use `to-list`");
  });

  test("docs/menard-spec.md §2.8.3 prelude table lists std/set and every export", () => {
    const stdlibSpec = section(spec, "#### 2.8.3 The standard library");
    const setRow = stdlibSpec
      .split("\n")
      .find((line) => line.startsWith("| `std/set`"));
    expect(setRow).toBeDefined();
    for (const name of liveExports) {
      expect(setRow).toContain(`\`${name}\``);
    }
  });

  test("docs/guide.md lists Set example under collections", () => {
    const collections = section(guide, "## Lists, maps, strings, characters");
    const sets = section(collections, "### Sets");
    expect(sets).toContain("import std/set as Set");
    expect(sets).toContain("Set.from-list");
    expect(sets).toContain("Set.to-list");
    const fence = [...sets.matchAll(/^```([^\n`]*)\n([\s\S]*?)^```$/gm)].find(
      (m) => m[2]!.includes("import std/set as Set"),
    );
    expect(fence).toBeDefined();
    expect(fence![1]!.trim()).toBe("menard");
  });

  test("examples/set.mnd is listed and uses Set.from-list and Set.to-list", () => {
    expect(example).toContain("import std/set as Set");
    expect(example).toContain("let main() -> Int");
    expect(example).toContain("Set.from-list");
    expect(example).toContain("Set.to-list");
    const row = examplesReadme
      .split("\n")
      .find((line) => line.startsWith("| `set.mnd`"));
    expect(row).toBeDefined();
  });
});
