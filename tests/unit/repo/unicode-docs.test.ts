import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const stringSource = read("stdlib/string.mnd");
const charSource = read("stdlib/char.mnd");
const stdlib = read("docs/stdlib.md");
const guide = read("docs/guide.md");
const spec = read("docs/menard-spec.md");
const runtimeAbi = read("docs/runtime-abi.md");
const conformance = read("docs/spec-conformance.md");
const decisions = read("docs/decisions.md");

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

  test("spec, runtime ABI, and conformance map specify the Unicode APIs and Char runtime", () => {
    expect(spec).not.toContain("str-chars");
    expect(spec).not.toContain("String.from-char` is.");
    for (const phrase of [
      "String.chars",
      "String.chars-replacing",
      "String.char-count",
      "String.from-chars",
      "Utf8Error",
      "InvalidByte",
      "Truncated",
      "maximal subpart",
      "WHATWG",
      "U+FFFD",
      "Char.to-code",
      "Char.from-code",
      "ASCII-only",
      "O(n)",
      "tail-recursive",
      "BOM",
      "normalis",
    ]) {
      expect(spec).toContain(phrase);
    }
    expect(spec).toContain("`std/string` | `@stable` | `length`, `byte`, `slice`, `concat`, `from-char`, `Utf8Error`, `chars`, `chars-replacing`, `char-count`, `from-chars`");
    expect(spec).toContain("`std/char` | `@stable` | `to-code`, `from-code`, `is-digit`");

    for (const phrase of [
      "Unicode and Char runtime (LIB-03",
      "mn_char_code",
      "mn_char_from_code",
      "runtime/src/char_text.c",
      "slots 155 and 156",
      "external",
    ]) {
      expect(runtimeAbi).toContain(phrase === "external" ? "extern" : phrase);
    }
    expect(runtimeAbi).toContain("extern slots 155 and 156");

    expect(conformance).toContain(
      "tests/semantic/unicode.test.ts::covers UTF-8 decode, replacement, scalar count, encoding, and Char code points",
    );
    expect(conformance).toContain(
      "tests/unit/repo/char-api.test.ts::predicates, ASCII case mapping, and scalar code-point conversion",
    );
    expect(conformance).toContain(
      "tests/unit/repo/unicode-docs.test.ts::docs/stdlib.md String section lists every live export and the UTF-8 policy",
    );
    expect(conformance).toContain(
      "tests/phase2/doctest.test.ts::reports against the original file and skips a rebuild",
    );
    expect(conformance).not.toContain("Unimplemented Arr, str-chars");
  });

  test("decisions records the dated LIB-03 UTF-8 policy and keeps historical allowlist rows", () => {
    expect(decisions).toContain('id="d-2026-12-30-lib-03"');
    expect(decisions).toContain(
      "## 2026-12-30 — Unicode text: strict UTF-8 decode and Char code points (LIB-03)",
    );
    expect(decisions).toContain(
      "[2026-12-30 — Unicode text: strict UTF-8 decode and Char code points (LIB-03)](#d-2026-12-30-lib-03)",
    );
    const start = decisions.indexOf(
      "## 2026-12-30 — Unicode text: strict UTF-8 decode and Char code points (LIB-03)",
    );
    expect(start).toBeGreaterThanOrEqual(0);
    const entry = decisions.slice(start, decisions.indexOf("## 2026-12-30 — Heap closures", start));
    for (const phrase of [
      "**Status:** current",
      "InvalidByte(offset)",
      "Truncated(offset)",
      "E0 80",
      "E2 82",
      "WHATWG",
      "maximal-subpart",
      "U+FFFD",
      "from-chars",
      "char-count",
      "tail-recursive",
      "1 MiB",
      "BOM",
      "No Unicode normalisation, anywhere",
      "ASCII-only",
      "runtime is confined to stdlib string, char, map, string-buffer, and",
      "mn_char_code",
      "mn_char_from_code",
      "157",
      "_Alignas(8)",
      "alloca",
    ]) {
      expect(entry).toContain(phrase);
    }
    expect(decisions).toContain("host builtins; the runtime-module allowlist adds `/stdlib/float.mnd`.");
    expect(decisions).toContain(
      "The runtime allowlist message becomes \"runtime is confined to stdlib string,",
    );
    expect(decisions).toContain("| 22 | **No Unicode normalisation, anywhere** |");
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
