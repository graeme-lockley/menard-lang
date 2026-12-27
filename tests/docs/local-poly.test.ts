import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..");
const spec = readFileSync(join(root, "docs/menard-spec.md"), "utf8");
const guide = readFileSync(join(root, "docs/guide.md"), "utf8");
const syntax = readFileSync(join(root, "docs/syntax.md"), "utf8");
const decisions = readFileSync(join(root, "docs/decisions.md"), "utf8");

const flat = (s: string) => s.replace(/\s+/g, " ");

function section(md: string, heading: string): string {
  const start = md.indexOf(heading);
  expect(start).toBeGreaterThanOrEqual(0);
  const bodyStart = start + heading.length;
  const rest = md.slice(bodyStart);
  const next = rest.search(/\n#{1,6} /);
  return md.slice(start, next >= 0 ? bodyStart + next : md.length);
}

function datedEntry(md: string, heading: string): string {
  const start = md.indexOf(heading);
  expect(start).toBeGreaterThanOrEqual(0);
  const bodyStart = start + heading.length;
  const rest = md.slice(bodyStart);
  const next = rest.search(/\n(?:<a id=|## \d{4}-\d{2}-\d{2} )/);
  return md.slice(start, next >= 0 ? bodyStart + next : md.length);
}

describe("LANG-11 docs", () => {
  test("spec §2.3 rule and value restriction", () => {
    const types = section(spec, "### 2.3 Types");
    expect(flat(types)).toContain(
      "top-level and explicit-parameter local functions generalize; ordinary local lets do not",
    );
    expect(flat(types)).toContain("value restriction");
    expect(flat(types)).toContain("ref([])");
    expect(flat(types)).toContain("syntactic values");
    expect(flat(types)).toContain("no implicit let-generalization");
  });

  test("decisions records explicit scope and deferred implicit generalization", () => {
    expect(decisions).toContain("#d-2026-12-29-lang-11");
    expect(decisions).toContain(
      "## 2026-12-29 — Local explicit-parameter functions generalize; ordinary local lets do not (LANG-11)",
    );
    const entry = datedEntry(
      decisions,
      "## 2026-12-29 — Local explicit-parameter functions generalize; ordinary local lets do not (LANG-11)",
    );
    expect(flat(entry)).toContain("explicit");
    expect(flat(entry)).toContain("value restriction");
    expect(flat(entry)).toContain("deferred");
    expect(flat(entry)).toContain("Implicit let-generalization");
    expect(flat(entry)).toContain("ref([])");
    // Navigation layer moves in the same commit.
    expect(decisions).toMatch(
      /\| types \| \[2026-12-29 — Local explicit-parameter functions generalize; ordinary local lets do not \(LANG-11\)\]\(#d-2026-12-29-lang-11\) \|/,
    );
  });

  test("guide and syntax exact sentence", () => {
    const poly = section(guide, "### Polymorphism");
    expect(flat(poly)).toContain(
      "top-level and explicit-parameter local functions generalize; ordinary local lets do not",
    );
    const syntaxSec = section(syntax, "### 2.1 Function declarations and function values");
    expect(flat(syntaxSec)).toContain(
      "top-level and explicit-parameter local functions generalize; ordinary local lets do not",
    );
  });

  test("spec sections stop claiming no local polymorphism", () => {
    const exec = section(spec, "## 0. Executive summary");
    expect(exec).toContain(
      "top-level and explicit-parameter local functions generalize; ordinary local lets do not",
    );
    const inst = section(spec, "#### 2.8.4 Instantiation and the derive engine");
    expect(inst).toContain("no implicit generalization step");
    expect(inst).not.toContain("needing no generalization step");
    const typer = section(spec, "### 3.3 Typer");
    expect(typer).toContain("explicit-parameter local functions generalize");
    expect(typer).toContain("value restriction");
    expect(typer).not.toContain("**no value\n  restriction problem**");
  });
});
