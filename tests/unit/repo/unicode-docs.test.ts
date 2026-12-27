import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const stringSource = read("stdlib/string.mnd");
const charSource = read("stdlib/char.mnd");
const stdlib = read("docs/stdlib.md");
const guide = read("docs/guide.md");

function section(md: string, heading: string): string {
  const start = md.indexOf(heading);
  expect(start).toBeGreaterThanOrEqual(0);
  const level = heading.match(/^#+/)![0].length;
  const rest = md.slice(start + heading.length);
  const next = rest.search(new RegExp(`\\n#{1,${level}} `));
  return md.slice(start, next >= 0 ? start + heading.length + next : md.length);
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

const stringExports = [...stringSource.matchAll(/^pub\s+(?:let|runtime|type)\s+([^\s(]+)/gm)].map(
  (m) => m[1]!,
);
const charExports = [...charSource.matchAll(/^pub\s+(?:let|runtime)\s+([^\s(]+)/gm)].map(
  (m) => m[1]!,
);

const stdlibString = section(stdlib, "## String");
const stdlibChar = section(stdlib, "## Char");
const guideStrings = section(guide, "### Strings and characters");

describe("LIB-03 Unicode documentation sync", () => {
  test("docs/stdlib.md String section lists every live export and the UTF-8 policy", () => {
    expect(stringExports).toEqual(
      expect.arrayContaining(["Utf8Error", "chars", "chars-replacing", "char-count", "from-chars"]),
    );
    for (const name of stringExports) expect(stdlibString).toContain(`\`${name}`);
    expect(stdlibString).toContain("`length`");
    expect(stdlibString).toContain("bytes");
    expect(stdlibString).toContain("never normalised");
    expect(stdlibString).toContain("combining");
    expect(stdlibString).toContain("BOM");
    expect(stdlibString).toContain("NUL");
    expect(stdlibString).toContain("O(n)");
    expect(stdlibString).toContain("InvalidByte(offset)");
    expect(stdlibString).toContain("Truncated(offset)");
    expect(stdlibString).toContain("InvalidByte(0)");
    expect(stdlibString).toContain("Truncated(0)");
    expect(stdlibString).toContain("WHATWG");
    expect(stdlibString).toContain("maximal-subpart");
    expect(stdlibString).toContain("U+FFFD");
    expect(stdlibString).toContain("from-char");
    expect(stdlibString).toContain("same error and offset");
    expect(stdlibString).not.toContain("str-chars");
  });

  test("docs/stdlib.md Char section lists code-point conversion and ASCII-only case", () => {
    for (const name of charExports) expect(stdlibChar).toContain(`\`${name}`);
    expect(stdlibChar).toContain("Unicode scalar");
    expect(stdlibChar).toContain("ASCII-only");
    expect(stdlibChar).toContain("surrogate");
    expect(stdlibChar).toContain("0x10FFFF");
    expect(stdlibChar).toContain("Char.to-upper('\\u{E9}') == '\\u{E9}'");
    expect(stdlibChar).toContain("`to-code(c)`");
    expect(stdlibChar).toContain("`from-code(n)`");
    expect(stdlibChar).toContain("`None`");
    expect(stdlibChar).not.toContain("There is no conversion between a `Char` and its code point");
  });

  test("the new stdlib functions carry doctests at their declarations", () => {
    for (const declaration of [
      "pub let chars(",
      "pub let chars-replacing(",
      "pub let char-count(",
      "pub let from-chars(",
    ]) {
      expect(docCommentBefore(stringSource, declaration)).toContain("@test");
    }
    for (const declaration of ["pub runtime to-code(", "pub runtime from-code("]) {
      expect(docCommentBefore(charSource, declaration)).toContain("@test");
    }
  });

  test("docs/guide.md Strings and characters explains bytes vs scalars and shows a chars loop", () => {
    for (const phrase of [
      "String.chars",
      "String.chars-replacing",
      "String.char-count",
      "String.from-chars",
      "Utf8Error",
      "InvalidByte(offset)",
      "Truncated(offset)",
      "U+FFFD",
      "WHATWG",
      "normalise",
      "BOM",
      "combining",
      "O(n)",
      "length",
      "bytes",
      "Char.to-code",
      "Char.from-code",
      "ASCII-only",
      "Char.to-upper('\\u{E9}') == '\\u{E9}'",
    ]) {
      expect(guideStrings).toContain(phrase);
    }
    const fragments = [...guideStrings.matchAll(/```menard-fragment\n([\s\S]*?)```/g)].map(
      (m) => m[1]!,
    );
    expect(fragments.some((body) => body.includes("String.chars(s)") && body.includes("recur("))).toBe(
      true,
    );
  });
});
