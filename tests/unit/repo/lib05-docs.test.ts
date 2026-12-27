import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

const jsonSource = read("stdlib/json.mnd");
const docsStdlib = read("docs/stdlib.md");
const guide = read("docs/guide.md");
const spec = read("docs/menard-spec.md");
const decisions = read("docs/decisions.md");
const migration = read("docs/migration.md");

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

const liveExports = [
  ...jsonSource.matchAll(/^pub\s+(?:let|runtime)\s+([^\s(]+)/gm),
].map((m) => m[1]!);

const expectedExports = ["encode", "encode-pretty", "decode", "error-message"];

const DECISION_HEADING =
  "## 2026-12-31 — JSON encoding is fallible and JSON floats use canonical text (LIB-05)";

describe("LIB-05 documentation sync", () => {
  test("stdlib/json.mnd live exports are the documented API with doc comments and @test lines", () => {
    expect([...liveExports].sort()).toEqual([...expectedExports].sort());
    for (const name of liveExports) {
      const doc = docCommentBefore(jsonSource, `pub let ${name}`);
      expect(doc).toContain("; @test");
    }
  });

  test("docs/stdlib.md Json section documents live exports, Result types, float policy and positions", () => {
    const jsonDocs = section(docsStdlib, "## Json");
    for (const name of liveExports) {
      expect(jsonDocs).toContain(`\`${name}`);
    }
    expect(jsonDocs).toContain("Result Str JsonError");
    expect(jsonDocs).toContain("Result Json JsonError");
    expect(jsonDocs).toContain("UnsupportedFloat");
    expect(jsonDocs).toContain("Float.to-str");
    expect(jsonDocs).toContain("error-message");
    expect(jsonDocs).toContain("JsonPos");
    expect(jsonDocs).toContain("offset");
    expect(jsonDocs).toContain("line");
    expect(jsonDocs).toContain("column");
    expect(jsonDocs).toContain("sorted");
    expect(jsonDocs).toContain("byte");
    expect(jsonDocs).toContain("two spaces");
  });

  test("docs/guide.md Paths, JSON, and time shows match Ok/Err and positioned errors", () => {
    const jsonGuide = section(guide, "### Paths, JSON, and time");
    expect(jsonGuide).toContain("Result Str JsonError");
    expect(jsonGuide).toContain("UnsupportedFloat");
    expect(jsonGuide).toContain("Float.to-str");
    expect(jsonGuide).toContain("sorted");
    expect(jsonGuide).toContain("JsonPos(offset, line, column)");
    expect(jsonGuide).toContain("error-message");
    const snippet = jsonGuide.match(
      /```menard-fragment\n[\s\S]*?match \(Json\.encode\(v\)\)[\s\S]*?```/,
    );
    expect(snippet).not.toBeNull();
    expect(snippet![0]).toContain("| Ok(");
    expect(snippet![0]).toContain("| Err(");
  });

  test("docs/menard-spec.md §2.8.3 row names both Result types and float text", () => {
    const stdlibSpec = section(spec, "#### 2.8.3 The standard library");
    const row = stdlibSpec
      .split("\n")
      .find((line) => line.startsWith("| `std/json`"));
    expect(row).toBeDefined();
    for (const bit of [
      "encode(v)",
      "encode-pretty(v)",
      "Result Str JsonError",
      "decode(s)",
      "Result Json JsonError",
      "Float.to-str",
      "§2.13",
      "UnsupportedFloat",
      "JsonPos",
      "offset/line/column",
      "error-message",
    ]) {
      expect(row).toContain(bit);
    }
  });

  test("docs/decisions.md LIB-05 entry is current, anchored and indexed", () => {
    expect(decisions).toContain(
      `<a id="d-2026-12-31-lib-05" name="d-2026-12-31-lib-05"></a>`,
    );
    expect(decisions).toContain(DECISION_HEADING);
    expect(decisions).toContain(
      "- [2026-12-31 — JSON encoding is fallible and JSON floats use canonical text (LIB-05)](#d-2026-12-31-lib-05)",
    );
    const entry = section(decisions, DECISION_HEADING);
    expect(entry).toContain("**Status:** current");
    expect(entry).toContain("Result Str JsonError");
    expect(entry).toContain("encode-pretty");
    expect(entry).toContain("UnsupportedFloat");
    expect(entry).toContain("Float.to-str");
    expect(entry).toContain("sorted");
    expect(entry).toContain("JsonPos");
    expect(entry).toContain("offset");
    expect(entry).toContain("line");
    expect(entry).toContain("column");
    expect(entry).toContain("error-message");
    expect(entry).toContain("Int.from-str");
    expect(entry).toContain("Float.from-str");
    expect(entry).toMatch(/breaking/i);
    expect(entry).toMatch(/fixed[- ]point/i);
    expect(entry).toContain("make check-fixed-point");
    expect(entry).toContain("2027");
    expect(entry).toContain("0.6.0");
    expect(entry).toContain("mn fix --rule json-encode");
    expect(entry).toContain("TOOL-12");
    expect(entry).toContain("deferred");
  });

  test("docs/migration.md LIB-05 section carries Was/Is/Codemod/Edition and the match rewrite", () => {
    expect(migration).toContain(`<a id="lib-05" name="lib-05"></a>`);
    const lib05 = section(migration, "## LIB-05");
    expect(lib05).toContain("**Was.**");
    expect(lib05).toContain("**Is.**");
    expect(lib05).toContain("**Codemod.**");
    expect(lib05).toContain("**Edition.**");
    expect(lib05).toContain("encode(...)");
    expect(lib05).toContain("match encode(...)");
    expect(lib05).toContain("match (Json.encode(v))");
    expect(lib05).toContain("mn fix --rule json-encode");
    expect(lib05).toContain("TOOL-12");
    expect(lib05).toContain("deferred");
    expect(lib05).toContain("2027");
    expect(lib05).toContain("0.6.0");
    expect(lib05).toContain("Result Str JsonError");
    expect(lib05).toContain("UnsupportedFloat");
    expect(lib05).toContain("Float.to-str");
    expect(lib05).toContain("JsonPos");
    expect(lib05).toContain("error-message");
    expect(lib05).toContain("sorted");
    expect(lib05).toContain("BadNumber");
    expect(lib05).toContain("UnexpectedChar");
  });
});
