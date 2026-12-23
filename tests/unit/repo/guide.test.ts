import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const guide = readFileSync(join(root, "docs/guide.md"), "utf8");
const spec = readFileSync(join(root, "docs/menard-spec.md"), "utf8");

function section(md: string, heading: string): string {
  const start = md.indexOf(heading);
  expect(start).toBeGreaterThanOrEqual(0);
  const bodyStart = start + heading.length;
  const rest = md.slice(bodyStart);
  const next = rest.search(/\n#{1,6} /);
  return md.slice(start, next >= 0 ? bodyStart + next : md.length);
}

function headingSlugs(md: string): string[] {
  const slugs: string[] = [];
  for (const line of md.split("\n")) {
    const m = line.match(/^#{1,6}\s+(.*)$/);
    if (!m) continue;
    slugs.push(
      m[1]!
        .toLowerCase()
        .replace(/[`*_~]/g, "")
        .replace(/[^a-z0-9 -]/g, "")
        .trim()
        .replace(/\s+/g, "-"),
    );
  }
  return slugs;
}

function specAnchors(text: string): string[] {
  return [...text.matchAll(/\[[^\]]*\]\(menard-spec\.md#([^)]+)\)/g)].map(
    (m) => m[1]!,
  );
}

function fencedBlocks(text: string): string[] {
  return [...text.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1]!);
}

const loopSection = section(guide, "### `loop` and `recur`");
const spec24 = section(spec, "### 2.4 ");
const spec25 = section(spec, "### 2.5 ");
const specSlugs = headingSlugs(spec);

function slugOfHeading(headingStart: string): string {
  const heading = spec.split("\n").find((line) => line.startsWith(headingStart));
  expect(heading).toBeDefined();
  return heading!
    .replace(/^#{1,6}\s+/, "")
    .toLowerCase()
    .replace(/[`*_~]/g, "")
    .replace(/[^a-z0-9 -]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

describe("guide control flow", () => {
  test("the guide documents while against the live special-form set", () => {
    expect(guide).not.toContain("There is no separate `while`");
    expect(loopSection).toContain("`while`");
    expect(loopSection).toMatch(/yields `Unit`/);
    expect(loopSection).toContain("`Ref`");

    const whileExample = fencedBlocks(guide).find((b) => /\bwhile\s*\(/.test(b));
    expect(whileExample).toBeDefined();
    expect(whileExample!).toContain("ref(");
    expect(whileExample!).toContain("set!(");

    const coreBlock = fencedBlocks(spec25).find(
      (b) => b.includes("while") && b.includes("recur") && b.includes("match"),
    );
    expect(coreBlock).toBeDefined();
    const coreHeads = coreBlock!.trim().split(/\s+/);
    expect(coreHeads).toContain("while");
    expect(coreHeads).toContain("return");

    for (const m of guide.matchAll(/There is no (?:separate )?`([^`]+)`/g)) {
      expect(coreHeads).not.toContain(m[1]!);
    }
    expect(spec24).toContain("**`while`, `return`, and `recur` are normative.**");
  });

  test("the loop and recur section names the tail rule and E_TYPE_RECUR_TAIL", () => {
    expect(loopSection).toContain("tail position");
    expect(loopSection).toContain("E_TYPE_RECUR_TAIL");
    expect(loopSection).toContain("recur");
  });

  test("control-flow sections link to spec 2.4 and 2.5", () => {
    const anchors = specAnchors(loopSection);
    expect(anchors.length).toBeGreaterThanOrEqual(2);
    for (const anchor of anchors) expect(specSlugs).toContain(anchor);
    expect(anchors).toContain(slugOfHeading("### 2.4 "));
    expect(anchors).toContain(slugOfHeading("### 2.5 "));

    for (const anchor of specAnchors(guide)) {
      expect(specSlugs).toContain(anchor);
    }
  });

  test("the arithmetic text links to spec 2.2", () => {
    const valuesSection = section(guide, "## Values and functions");
    const anchors = specAnchors(valuesSection);
    expect(anchors).toContain(slugOfHeading("### 2.2 "));
  });
});
