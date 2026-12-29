import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");
const intSource = read("stdlib/int.mnd");
const stringSource = read("stdlib/string.mnd");
const floatSource = read("stdlib/float.mnd");
const docs = read("docs/stdlib.md");
const guide = read("docs/guide.md");
const spec = read("docs/menard-spec.md");
const decisions = read("docs/decisions.md");

const collapse = (text: string) => text.replace(/\s+/g, " ").trim();

function section(markdown: string, heading: string): string {
  const marker = `\n${heading}\n`;
  const start = markdown.indexOf(marker);
  expect(start).toBeGreaterThanOrEqual(0);
  const rest = markdown.slice(start + marker.length);
  const next = rest.search(/\n## /);
  return next >= 0 ? rest.slice(0, next) : rest;
}

function subSection(markdown: string, heading: string): string {
  const marker = `\n${heading}\n`;
  const start = markdown.indexOf(marker);
  expect(start).toBeGreaterThanOrEqual(0);
  const rest = markdown.slice(start + marker.length);
  const next = rest.search(/\n#{2,3} /);
  return next >= 0 ? rest.slice(0, next) : rest;
}

function docBlockBefore(source: string, declaration: string): string {
  const at = source.indexOf(declaration);
  expect(at).toBeGreaterThan(0);
  const lines = source.slice(0, at).trimEnd().split("\n");
  let first = lines.length;
  while (first > 0 && lines[first - 1]!.startsWith(";")) first--;
  return lines.slice(first).join("\n");
}

function doctests(block: string): string[] {
  return [...block.matchAll(/^; @test (.*)$/gm)].map((match) => match[1]!);
}

function rowCells(sectionText: string, signature: string): string[] {
  const matches = sectionText
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .map((line) =>
      line
        .split(/(?<!\\)\|/)
        .slice(1, -1)
        .map((cell) => cell.trim()),
    )
    .filter((cells) => cells.length >= 4 && cells[2] === `\`${signature}\``);
  expect(matches).toHaveLength(1);
  return matches[0]!;
}

describe("LIB-14 numeric helpers documentation sync", () => {
  test("Int.pow and base conversion exports, signatures and doctests are documented", () => {
    const intExports = [...intSource.matchAll(/^pub\s+let\s+([A-Za-z0-9_-]+)/gm)].map(
      (match) => match[1]!,
    );
    expect(intExports).toEqual(["from-str", "to-float", "pow", "from-str-base"]);
    expect(intSource).toContain("pub let pow(base: Int, exp: Int) -> Int");
    expect(intSource).toContain(
      "pub let from-str-base(s: Str, base: Int) -> Maybe Int",
    );
    expect(stringSource).toContain(
      "pub let from-int-base(n: Int, base: Int) -> Str",
    );
    expect(stringSource).not.toMatch(/^import\s+std\/int\b/m);

    const powBlock = docBlockBefore(intSource, "pub let pow(");
    expect(powBlock).toContain(
      "; The value of base raised to exp, wrapping modulo 2^63 like multiplication.",
    );
    expect(doctests(powBlock)).toEqual([
      "pow(2, 10) => 1024",
      'show(pow(2, 62)) => "-4611686018427387904"',
      "pow(2, 63) => 0",
      "pow(0, 0) => 1",
      "pow(5, 0) => 1",
      "pow(0, 1) => 0",
      "pow(1, -7) => 1",
      "pow(-1, -3) => -1",
      "pow(-1, -4) => 1",
      'pow(-1, from-str("-4611686018427387904") ?? 0) => 1',
      "pow(2, -1) => 0",
      "pow(0, -1) => 0",
    ]);

    const fromStrBaseBlock = docBlockBefore(intSource, "pub let from-str-base(");
    expect(fromStrBaseBlock).toContain(
      "; The integer spelled by s in base, or None when base is outside 2..16 or s is not a valid numeral.",
    );
    expect(doctests(fromStrBaseBlock)).toEqual([
      'from-str-base("ff", 16) => Some(255)',
      'from-str-base("FF", 16) => Some(255)',
      'from-str-base("-ff", 16) => Some(-255)',
      'show(from-str-base("11111111111111111111111111111111111111111111111111111111111111", 2)) => "Some(4611686018427387903)"',
      'show(from-str-base("-100000000000000000000000000000000000000000000000000000000000000", 2)) => "Some(-4611686018427387904)"',
      'from-str-base("00012", 10) => Some(12)',
      'from-str-base("-0", 10) => Some(0)',
      'from-str-base("", 10) => None',
      'from-str-base("-", 10) => None',
      'from-str-base("+12", 10) => None',
      'from-str-base(" 12", 10) => None',
      'from-str-base("12 ", 10) => None',
      'from-str-base("12x", 10) => None',
      'from-str-base("2", 2) => None',
      'from-str-base("g", 16) => None',
      'from-str-base("1", 1) => None',
      'from-str-base("1", 17) => None',
      'show(from-str-base("4611686018427387903", 10)) => "Some(4611686018427387903)"',
      'from-str-base("4611686018427387904", 10) => None',
      'show(from-str-base("-4611686018427387904", 10)) => "Some(-4611686018427387904)"',
      'from-str-base("-4611686018427387905", 10) => None',
      'show(from-str-base("3fffffffffffffff", 16)) => "Some(4611686018427387903)"',
      'from-str-base("4000000000000000", 16) => None',
      'show(from-str-base("-4000000000000000", 16)) => "Some(-4611686018427387904)"',
      'from-str-base("-4000000000000001", 16) => None',
    ]);

    const fromIntBaseBlock = docBlockBefore(stringSource, "pub let from-int-base(");
    expect(fromIntBaseBlock).toContain(
      "; The spelling of n in base 2..16 with lowercase digits, or the empty string when base is outside that range.",
    );
    expect(doctests(fromIntBaseBlock)).toEqual([
      'from-int-base(255, 16) => "ff"',
      'from-int-base(255, 2) => "11111111"',
      'from-int-base(0, 2) => "0"',
      'from-int-base(-255, 16) => "-ff"',
      'from-int-base(-3, 10) => "-3"',
      'from-int-base(0 - 1000000000000000000 - 1000000000000000000 - 1000000000000000000 - 1000000000000000000 - 611686018427387904, 16) => "-4000000000000000"',
      'from-int-base(0 - 1000000000000000000 - 1000000000000000000 - 1000000000000000000 - 1000000000000000000 - 611686018427387904, 2) => "-100000000000000000000000000000000000000000000000000000000000000"',
      'from-int-base(10, 1) => ""',
      'from-int-base(10, 17) => ""',
    ]);
  });

  test("Int.to-float and Float.to-int cross-reference each other without duplicate implementations", () => {
    const toFloatBlock = docBlockBefore(intSource, "pub let to-float(");
    expect(toFloatBlock).toContain("Float.to-int");
    expect(toFloatBlock).toContain("stdlib/float.mnd");

    const toIntBlock = docBlockBefore(floatSource, "pub let to-int(");
    expect(toIntBlock).toContain("Int.to-float");
    expect(toIntBlock).toContain("stdlib/int.mnd");

    expect(intSource.match(/^pub\s+let\s+to-float\b/gm)).toHaveLength(1);
    expect(intSource).not.toMatch(/^pub\s+(?:let|runtime)\s+to-int\b/m);
    expect(floatSource.match(/^pub\s+let\s+to-int\b/gm)).toHaveLength(1);
    expect(floatSource).not.toMatch(/^pub\s+(?:let|runtime)\s+to-float\b/m);

    const intToFloat =
      intSource.slice(intSource.indexOf("pub let to-float("), intSource.indexOf("; The value of base"));
    expect(intToFloat).toContain("String.from-int");
    expect(intToFloat).toContain("Float.from-str");
    expect(intToFloat).not.toContain("runtime");
    expect(intToFloat).not.toContain("extern");

    const floatToInt =
      floatSource.slice(floatSource.indexOf("pub let to-int("), floatSource.indexOf("; The decimal"));
    expect(floatToInt).toContain("to-int-trunc");
    expect(floatSource.match(/^runtime\s+to-int-trunc\b/gm)).toHaveLength(1);
    expect(floatToInt).not.toContain("Int.to-float(");
  });

  test("docs/stdlib.md Int and String rows and guide prose match the live API", () => {
    const intSection = section(docs, "## Int");
    const stringSection = section(docs, "## String");
    const floatSection = section(docs, "## Float");

    expect(rowCells(stringSection, "from-int-base(n: Int, base: Int) -> Str")).toEqual([
      "`from-int-base(n, base)`",
      'The lowercase spelling of `n` in base `2..16`, or `""` when `base` is outside that range. Negative numbers take a leading `"-"`, and `-4611686018427387904` never negates.',
      "`from-int-base(n: Int, base: Int) -> Str`",
      "The spelling of n in base 2..16 with lowercase digits, or the empty string when base is outside that range.",
    ]);
    expect(rowCells(intSection, "pow(base: Int, exp: Int) -> Int")).toEqual([
      "`pow(base, exp)`",
      "`base` raised to `exp` with wrapping multiplication modulo 2^63. `0^0` is `1`; a negative exponent yields the truncated reciprocal (`1` for base 1, parity of `-1` for base -1, otherwise `0`), never a panic.",
      "`pow(base: Int, exp: Int) -> Int`",
      "The value of base raised to exp, wrapping modulo 2^63 like multiplication.",
    ]);
    expect(rowCells(intSection, "from-str-base(s: Str, base: Int) -> Maybe Int")).toEqual([
      "`from-str-base(s, base)`",
      "`Some` of the integer when `s` is an optional leading `-` followed by one or more digits valid in base `2..16` (ASCII `0-9`, `a-f`, case-insensitive) inside the 63-bit range, otherwise `None`.",
      "`from-str-base(s: Str, base: Int) -> Maybe Int`",
      "The integer spelled by s in base, or None when base is outside 2..16 or s is not a valid numeral.",
    ]);

    const intProse = collapse(intSection);
    for (const phrase of [
      "`Int.pow(base, exp)` uses binary exponentiation",
      "wrapping `*`",
      "modulo 2^63",
      "`Int.pow(0, 0)` is `1`",
      "A negative exponent never panics and never negates `exp`",
      "`String.from-int-base(n, base)` spells `n` in base `2..16` with lowercase",
      "any base outside `2..16` returns the empty string `\"\"`",
      "`Int.from-str-base(s, base)` is the reverse parser",
      "case-insensitively",
      "values outside the 63-bit range all return `None` without wrapping",
      "`Int.to-float` (implemented in `stdlib/int.mnd`)",
      "`Float.to-int` (implemented in `stdlib/float.mnd`)",
      "[`std/float`](#float)",
    ]) {
      expect(intProse).toContain(phrase);
    }

    const floatProse = collapse(floatSection);
    for (const phrase of [
      "`Int.to-float(n)` in `stdlib/int.mnd`",
      "`Float.to-int` in `stdlib/float.mnd` truncates toward zero",
      "[Int section](#int)",
    ]) {
      expect(floatProse).toContain(phrase);
    }

    const guideValues = collapse(section(guide, "## Values and functions"));
    expect(guideValues).toContain("Int.pow");
    expect(guideValues).toContain("wrapping multiplication");
    expect(guideValues).toContain("truncated reciprocal");

    const guideStrings = collapse(subSection(guide, "### Strings and characters"));
    for (const phrase of [
      "`Int.from-str`",
      "`Int.pow`",
      "`Int.from-str-base`",
      "`String.from-int-base`",
      "base `2..16`",
      "case-insensitive `a-f`",
      "lowercase digits",
    ]) {
      expect(guideStrings).toContain(phrase);
    }

    const specStringRow = spec.split("\n").find((line) => line.startsWith("| `std/string`"));
    const specIntRow = spec.split("\n").find((line) => line.startsWith("| `std/int`"));
    expect(specStringRow).toContain("`from-int-base`");
    expect(specIntRow).toMatch(/`from-str`, `to-float`, `pow`, `from-str-base`/);
  });

  test("decisions records the LIB-14 negative-exponent, 0^0 and base rules", () => {
    const heading =
      "## 2026-12-31 — Integer powers and base conversion helpers (LIB-14)";
    expect(decisions).toContain(
      '<a id="d-2026-12-31-lib-14" name="d-2026-12-31-lib-14"></a>',
    );
    expect(decisions).toContain(heading);
    expect(decisions).toContain(
      "- [2026-12-31 — Integer powers and base conversion helpers (LIB-14)](#d-2026-12-31-lib-14)",
    );
    const entry = collapse(section(decisions, heading));
    expect(entry).toContain("**Status:** current");
    for (const phrase of [
      "wrapping `*` modulo 2^63",
      "`0^0 = 1`",
      "negative exponent",
      "never negates `exp`",
      "truncated integer reciprocal",
      "lowercase digits",
      "base `2..16`",
      'empty-string sentinel `""`',
      "`None` sentinel",
      "case-insensitive `a-f`/`A-F`",
      "`String.hex-value`",
      "`String.is-digit-byte`",
      "`max-int + 1`",
      "`min-int - 1`",
      "`Int.to-float`/`Float.to-int`",
      "LIB-01",
      "no duplicate implementation",
      "fixed-point",
      "`bc0 == bc1`",
    ]) {
      expect(entry).toContain(phrase);
    }
  });
});
