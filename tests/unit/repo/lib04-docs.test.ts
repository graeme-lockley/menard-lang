import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

const listSource = read("stdlib/list.mnd");
const poolSource = read("src/pool/pool.mnd");
const docsStdlib = read("docs/stdlib.md");
const decisions = read("docs/decisions.md");
const note = read("docs/notes/lib04-sort.md");
const spec = read("docs/menard-spec.md");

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

describe("LIB-04 documentation sync", () => {
  test("stdlib and decisions state stable O(n log n) and pool uses List.sort", () => {
    const sortDoc = docCommentBefore(listSource, "pub let sort[a](xs: List a)");
    const sortByDoc = docCommentBefore(
      listSource,
      "pub let sort-by[a, b](key: (a) -> b, xs: List a)",
    );
    for (const doc of [sortDoc, sortByDoc]) {
      expect(doc).toContain("stable");
      expect(doc).toContain("O(n log n)");
    }
    expect(sortDoc).toContain("equal elements keep their earlier position");
    expect(sortByDoc).toContain("equal keys keep");

    expect(listSource).not.toMatch(/\blet\s+(insert|sort-onto|insert-by|sort-by-onto)\b/);
    expect(listSource).toMatch(/\blet\s+merge\b/);
    expect(listSource).toMatch(/\blet\s+merge-keyed\b/);

    const sortRow = docsStdlib.split("\n").find((line) => line.startsWith("| `sort(xs)` |"));
    const sortByRow = docsStdlib
      .split("\n")
      .find((line) => line.startsWith("| `sort-by(key, xs)` |"));
    expect(sortRow).toContain("stable, O(n log n)");
    expect(sortByRow).toContain("stable, O(n log n)");
    expect(sortRow).toContain("derived order of `compare`");
    expect(sortByRow).toContain("Equal keys keep the earlier element first");

    expect(poolSource).toContain("import std/list");
    expect(poolSource).not.toMatch(/\b(str-insert-sorted|sort-strs)\b/);
    expect(poolSource.match(/\bsort\(/g)?.length ?? 0).toBeGreaterThanOrEqual(3);

    expect(decisions).toContain('id="d-2026-12-27-lib-04"');
    expect(decisions).toContain(
      "## 2026-12-27 — Stable merge sort for `List` and the static pool (LIB-04)",
    );
    expect(decisions).toMatch(
      /\[2026-12-27 —[^\]]*\(LIB-04\)\]\(#d-2026-12-27-lib-04\)/,
    );
    const adr = section(
      decisions,
      "## 2026-12-27 — Stable merge sort for `List` and the static pool (LIB-04)",
    );
    expect(adr).toContain("**Status:** current");
    expect(adr).toContain("merge sort");
    expect(adr).toContain("§2.11.O");
    expect(adr).toContain("bitcode fixed point");
    expect(adr).toContain("runtime ABI");
    expect(adr).toContain("Recomputing `key`");

    expect(note).toContain("not measurable in the total");
    expect(note).toContain("111.4 s");
    expect(note).toContain("110.7 s");
    expect(note).toContain("7.40");
    expect(note).toContain("4.65");
    expect(note).toContain("18.6 s");
    expect(note).toContain("1.2 s");

    const specOrder = section(spec, "#### 2.11.O — Order")
      .replace(/\*/g, "")
      .replace(/\s+/g, " ");
    expect(specOrder).toContain("The static pool has one canonical order.");
    expect(specOrder).toContain(
      "deduplicated by byte content and emitted sorted by byte content",
    );
    expect(specOrder).toContain("§2.2.1");
  });
});
