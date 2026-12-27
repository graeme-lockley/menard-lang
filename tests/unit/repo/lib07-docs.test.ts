import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

const listSource = read("stdlib/list.mnd");
const mapSource = read("stdlib/map.mnd");
const setSource = read("stdlib/set.mnd");
const stringSource = read("stdlib/string.mnd");
const maybeSource = read("stdlib/maybe.mnd");
const resultSource = read("stdlib/result.mnd");
const stdlib = read("docs/stdlib.md");
const guide = read("docs/guide.md");
const spec = read("docs/menard-spec.md");
const decisions = read("docs/decisions.md");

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

function liveExports(source: string): string[] {
  return [...source.matchAll(/^pub\s+let\s+([^\s(\[]+)/gm)].map((m) => m[1]!);
}

function signatureLine(source: string, name: string): string {
  const line = source
    .split("\n")
    .find((candidate) => {
      const prefix = `pub let ${name}`;
      if (!candidate.startsWith(prefix)) return false;
      const rest = candidate.slice(prefix.length);
      return rest.startsWith("(") || rest.startsWith("[");
    });
  expect(line).toBeDefined();
  return line!.replace(/\s*[={]\s*$/, "").trim();
}

const addedSignatures: Record<string, string[]> = {
  list: [
    "pub let foldr[a, b](f: (a, b) -> b, acc: b, xs: List a) -> b",
    "pub let map2[a, b, c](f: (a, b) -> c, ys: List b, xs: List a) -> List c",
    "pub let map3[a, b, c, d](f: (a, b, c) -> d, ys: List b, zs: List c, xs: List a) -> List d",
    "pub let map4[a, b, c, d, e](f: (a, b, c, d) -> e, ys: List b, zs: List c, ws: List d, xs: List a) -> List e",
    "pub let map5[a, b, c, d, e, r](f: (a, b, c, d, e) -> r, ys: List b, zs: List c, ws: List d, vs: List e, xs: List a) -> List r",
    "pub let take-while[a](f: (a) -> Bool, xs: List a) -> List a",
    "pub let drop-while[a](f: (a) -> Bool, xs: List a) -> List a",
    "pub let scanl[a, b](f: (b, a) -> b, acc: b, xs: List a) -> List b",
    "pub let chunks[a](n: Int, xs: List a) -> List (List a)",
    "pub let unique[a](xs: List a) -> List a",
    "pub let group-by[a, b](f: (a) -> b, xs: List a) -> List (b * List a)",
    "pub let count[a](f: (a) -> Bool, xs: List a) -> Int",
    "pub let find-index[a](f: (a) -> Bool, xs: List a) -> Maybe Int",
    "pub let zip-with[a, b, c](f: (a, b) -> c, ys: List b, xs: List a) -> List c",
  ],
  map: [
    "pub let update[k, v](k2: k, f: (Maybe v) -> Maybe v, m: Map k v) -> Map k v",
    "pub let partition[k, v](f: (k, v) -> Bool, m: Map k v) -> Map k v * Map k v",
    "pub let union[k, v](other: Map k v, m: Map k v) -> Map k v",
    "pub let intersect[k, v](other: Map k v, m: Map k v) -> Map k v",
    "pub let diff[k, v](other: Map k v, m: Map k v) -> Map k v",
    "pub let foldr[k, v, b](f: (b, k * v) -> b, acc: b, m: Map k v) -> b",
  ],
  set: [
    "pub let foldr[a, b](f: (b, a) -> b, acc: b, s: Set a) -> b",
    "pub let partition[a](f: (a) -> Bool, s: Set a) -> Set a * Set a",
  ],
  string: [
    "pub let reverse(s: Str) -> Str",
    "pub let pad-left(n: Int, fill: Char, s: Str) -> Str",
    "pub let pad-right(n: Int, fill: Char, s: Str) -> Str",
    "pub let pad(n: Int, fill: Char, s: Str) -> Str",
    "pub let indexes(needle: Str, s: Str) -> List Int",
    "pub let to-upper(s: Str) -> Str",
    "pub let to-lower(s: Str) -> Str",
  ],
  maybe: [
    "pub let map3[a, b, c, d](f: (a, b, c) -> d, ma: Maybe a, mb: Maybe b, mc: Maybe c) -> Maybe d",
    "pub let map4[a, b, c, d, e](f: (a, b, c, d) -> e, ma: Maybe a, mb: Maybe b, mc: Maybe c, md: Maybe d) -> Maybe e",
    "pub let map5[a, b, c, d, e, r](f: (a, b, c, d, e) -> r, ma: Maybe a, mb: Maybe b, mc: Maybe c, md: Maybe d, me: Maybe e) -> Maybe r",
  ],
  result: [
    "pub let map3[a, b, c, d, e](f: (a, b, c) -> d, ra: Result a e, rb: Result b e, rc: Result c e) -> Result d e",
    "pub let map4[a, b, c, d, r, e](f: (a, b, c, d) -> r, ra: Result a e, rb: Result b e, rc: Result c e, rd: Result d e) -> Result r e",
    "pub let map5[a, b, c, d, g, r, e](f: (a, b, c, d, g) -> r, ra: Result a e, rb: Result b e, rc: Result c e, rd: Result d e, r5: Result g e) -> Result r e",
  ],
};

const sources: Record<string, string> = {
  list: listSource,
  map: mapSource,
  set: setSource,
  string: stringSource,
  maybe: maybeSource,
  result: resultSource,
};

const addedNames: Record<string, string[]> = Object.fromEntries(
  Object.entries(addedSignatures).map(([module, signatures]) => [
    module,
    signatures.map((sig) => sig.match(/^pub let ([^\s(\[]+)/)![1]!),
  ]),
);

describe("LIB-07 documentation sync", () => {
  test("each module exports the exact new signatures", () => {
    for (const [module, signatures] of Object.entries(addedSignatures)) {
      const source = sources[module]!;
      const names = addedNames[module]!;
      expect(names.length).toBe(signatures.length);
      for (const name of names) {
        expect(liveExports(source)).toContain(name);
      }
      for (const signature of signatures) {
        const name = signature.match(/^pub let ([^\s(\[]+)/)![1]!;
        expect(signatureLine(source, name)).toBe(signature);
      }
    }
  });

  test("every new pub let has a doc comment, summary, and at least one @test", () => {
    for (const [module, names] of Object.entries(addedNames)) {
      const source = sources[module]!;
      for (const name of names) {
        const declaration = `pub let ${name}`;
        const match = source.match(new RegExp(`^${declaration}(?=\\[|\\()`, "m"));
        expect(match).not.toBeNull();
        const doc = docCommentBefore(source, match![0]);
        expect(doc).toContain("; @test");
        const summary = doc
          .split("\n")
          .some((line) => line.startsWith("; ") && !line.startsWith("; @test") && line.trim() !== ";");
        expect(summary).toBe(true);
      }
    }
  });

  test("every new export appears in its docs/stdlib.md section and spec 2.8.3 row", () => {
    const sections: Record<string, string> = {
      list: section(stdlib, "## List"),
      map: section(stdlib, "## Map"),
      set: section(stdlib, "## Set"),
      string: section(stdlib, "## String"),
      maybe: section(stdlib, "## Maybe"),
      result: section(stdlib, "## Result"),
    };
    const stdlibSpec = section(spec, "#### 2.8.3 The standard library");
    for (const [module, names] of Object.entries(addedNames)) {
      const sectionText = sections[module]!;
      const row = stdlibSpec
        .split("\n")
        .find((line) => line.startsWith(`| \`std/${module}\``));
      expect(row).toBeDefined();
      for (const name of names) {
        expect(sectionText).toContain(`\`${name}`);
        expect(sectionText).toMatch(
          new RegExp(`^\\| \`${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[(\`\\s]`, "m"),
        );
        expect(row).toContain(`\`${name}\``);
      }
    }
  });

  test("docs/stdlib.md has the Elm comparison table and deliberate divergences", () => {
    const comparison = section(
      stdlib,
      "## Collections: Elm parity and deliberate divergences",
    );
    expect(comparison).toContain("Elm module");
    expect(comparison).toContain("Menard before LIB-07");
    expect(comparison).toContain("Added by LIB-07");
    expect(comparison).toContain("`List.sortWith`");
    expect(comparison).toContain("No `List.sortWith` — not added.");
    expect(comparison).toContain("caller-supplied comparator");
    expect(comparison).toContain("§2.11.O");
    expect(comparison).toContain("No `Array` — not added.");
    expect(comparison).toContain("non-goal");
    expect(comparison).toContain("No `Basics` additions.");
    expect(comparison).toContain("`??` is the `withDefault` form.");
    const flatComparison = comparison.replace(/\s+/g, " ");
    expect(flatComparison).toContain("language `compare` key order");
    expect(comparison).toContain("code-point-based");
    expect(comparison).toContain("ASCII");
    for (const names of Object.values(addedNames)) {
      for (const name of names) {
        expect(comparison).toContain(`\`${name}`);
      }
    }
    expect(listSource).not.toMatch(/sort-with|sortWith/);
    expect(existsSync(join(root, "stdlib/array.mnd"))).toBe(false);
  });

  test("docs/guide.md collections section names the additions and links the table", () => {
    const collections = section(guide, "## Lists, maps, strings, characters");
    for (const phrase of [
      "List.foldr",
      "List.map2",
      "List.map5",
      "List.group-by",
      "List.scanl",
      "Map.update",
      "Map.union",
      "Set.partition",
      "String.reverse",
      "pad-left",
      "pad-right",
      "`pad`",
      "String.indexes",
      "Maybe.map3",
      "Maybe.map5",
      "Result.map3",
      "Result.map5",
      "stdlib.md#collections-elm-parity-and-deliberate-divergences",
    ]) {
      expect(collections).toContain(phrase);
    }
  });

  test("docs/decisions.md records the dated LIB-07 entry and Topic index bullet", () => {
    const heading =
      "## 2026-12-31 — Collection API fills to Elm parity and deliberate divergences (LIB-07)";
    expect(decisions).toContain('id="d-2026-12-31-lib-07"');
    expect(decisions).toContain(heading);
    expect(decisions).toContain(
      "[2026-12-31 — Collection API fills to Elm parity and deliberate divergences (LIB-07)](#d-2026-12-31-lib-07)",
    );
    expect(decisions.indexOf(heading)).toBeLessThan(
      decisions.indexOf("## 2026-12-30 — Unicode text: strict UTF-8 decode and Char code points (LIB-03)"),
    );
    const entry = section(decisions, heading).replace(/\s+/g, " ");
    for (const phrase of [
      "**Status:** current",
      "derived order",
      "§2.11.O",
      "`List.sortWith` is **not added**",
      "`Array` is **not added**",
      "non-goal",
      "`Basics` gains nothing",
      "`??` remains the `withDefault` form",
      "language `compare` order",
      "U+FFFD",
    ]) {
      expect(entry).toContain(phrase);
    }
  });
});
