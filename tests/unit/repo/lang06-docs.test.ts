import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { diagnose } from "../../../host/src/interp/index.ts";
import { createHost, createVirtualFs } from "../../../host/src/host/index.ts";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const decisions = read("docs/decisions.md");
const spec = read("docs/menard-spec.md");
const syntax = read("docs/syntax.md");
const guide = read("docs/guide.md");
const stdlib = read("docs/stdlib.md");
const readme = read("README.md");
const migration = read("docs/migration.md");
const stringCalc = read("examples/sc.mnd");
const formatting = read("docs/formatting.md");

function section(md: string, startHeading: string): string {
  const start = md.indexOf(startHeading);
  expect(start).toBeGreaterThanOrEqual(0);
  const level = startHeading.match(/^#+/)![0].length;
  const rest = md.slice(start + startHeading.length);
  const next = rest.search(new RegExp(`\\n#{1,${level}} `));
  return md.slice(start, next >= 0 ? start + startHeading.length + next : md.length);
}

const adrAnchor = 'id="d-2026-12-27-lang-06"';
const adrHeading = "## 2026-12-27 — Propagate with `?`, default with `??` (LANG-06)";

describe("LANG-06 ADR", () => {
  test("records the decision, migration, edition and version", () => {
    expect(decisions).toContain(adrAnchor);
    expect(decisions).toContain(adrHeading);
    const adr = section(decisions, adrHeading);
    expect(adr).toContain("**Status:** current");
    expect(adr).toContain("postfix");
    expect(adr).toContain("`??`");
    expect(adr).toContain("E_TYPE_QUESTION_RETURN");
    expect(adr).toContain("`? 0`");
    expect(adr).toContain("`?? 0`");
    expect(adr).toContain("Result.map-error");
    expect(adr).toContain("2027");
    expect(adr).toContain("0.6.0");
    expect(adr).toContain("bitcode");
  });

  test("supersedes the 2026-10-17 rejection and amends the 2026-10-10 `?` rule", () => {
    expect(decisions).toContain(
      "**Status:** superseded by [2026-12-27 — Propagate with `?`, default with `??` (LANG-06)](#d-2026-12-27-lang-06)",
    );
    const mapEntry = section(decisions, "## 2026-10-10 — Map literals and `?`");
    expect(mapEntry).toContain("**Amended:**");
    expect(mapEntry).toContain("#d-2026-12-27-lang-06");
  });

  test("navigation Current rules syntax row points at the new ADR", () => {
    expect(decisions).toMatch(
      /\| syntax \| \[2026-12-27 — Propagate with `\?`, default with `\?\?` \(LANG-06\)\]\(#d-2026-12-27-lang-06\) \|/,
    );
  });
});

describe("spec 2.4/2.5 and syntax 5.3", () => {
  test("spec defines postfix ? propagation and ?? fallback with full typing rules", () => {
    const spec24 = section(spec, "### 2.4 ");
    expect(spec24).toContain("`?` and `??` are normative");
    expect(spec24).toContain("postfix");
    expect(spec24).toMatch(/binds tighter than\s+every infix operator/);
    expect(spec24).toContain("right-associative at precedence 0");
    expect(spec24).toContain("E_TYPE_QUESTION_RETURN");
    expect(spec24).toContain("Result.map-error");
    expect(spec24).toContain("exactly");
    expect(spec24).toContain("unwindReturn");
    expect(spec24).toContain("List.head(xs) ?");
    expect(spec24).toContain("Int.from-str(s) ?? 0");

    const spec25 = section(spec, "### 2.5 ");
    expect(spec25).toContain("(? expr)");
    expect(spec25).toContain("(?? expr default)");
    expect(spec25).toContain("(return None)");
    expect(spec25).toContain("(return (Err b))");
  });

  test("spec worked example typechecks", () => {
    const spec24 = section(spec, "### 2.4 ");
    const block = [...spec24.matchAll(/```[^\n]*\n([\s\S]*?)```/g)]
      .map((m) => m[1]!)
      .find((b) => b.includes("parse-or-fail"));
    expect(block).toBeDefined();
    const src = `import std/int as Int\nimport std/list as List\nimport std/result as Result\n\n${block}`;
    const host = createHost({ fs: createVirtualFs({ "/spec.mnd": src }), argv: [] });
    expect(diagnose(src, { path: "/spec.mnd", host })).toEqual([]);
  });

  test("syntax 5.3 updates precedence, postfix ?, binary ?? and lowering", () => {
    const s53 = section(syntax, "### 5.3 Operators");
    expect(s53).toContain("postfix");
    expect(s53).toContain("| postfix | `?` |");
    expect(s53).toContain("| 0 | `??` |");
    expect(s53).toContain("right-associative");
    expect(s53).toContain("(f(x) ?) + 1");
    expect(s53).toContain("(x |> f()) ?");
    expect(s53).toContain("xs |> List.head() ?? 0");

    const lower = section(syntax, "## 8. Lowering");
    expect(lower).toContain("| `e ?` |");
    expect(lower).toContain("| `e ?? d` |");
    expect(lower).toContain("(return None)");
    expect(lower).toContain("(Err _) d");
  });
});


describe("guide propagation before fallback (AC3)", () => {
  const failSection = section(guide, "## When things are missing or fail");
  const flat = failSection.replace(/\s+/g, " ");

  test("teaches ? propagation first and ?? as the fallback", () => {
    const propagate = flat.indexOf("`?` propagates failure");
    const fallback = flat.indexOf("When you only need a fallback");
    expect(propagate).toBeGreaterThanOrEqual(0);
    expect(fallback).toBeGreaterThan(propagate);
    expect(flat).toContain("E_TYPE_QUESTION_RETURN");
    expect(flat).toContain("`??` only supplies a default");
  });

  test("error-discarding is stated only for ??", () => {
    const fallback = flat.indexOf("When you only need a fallback");
    const discarded = flat.indexOf("error payload is discarded");
    expect(discarded).toBeGreaterThan(fallback);
    expect(flat.slice(0, fallback)).not.toContain("discard");
    expect(flat.slice(fallback)).toContain("`??` only supplies a default");
  });
});

describe("stdlib README examples (AC4)", () => {
  test("stdlib updates Maybe, Result, List.head, nth, Map.lookup and the top note", () => {
    const top = stdlib.slice(0, stdlib.indexOf("## Basics"));
    expect(top).toContain("`??` when you need a fallback");
    expect(top).toContain("`?` propagates the failure");

    const maybe = section(stdlib, "## Maybe");
    expect(maybe).toContain("xs \\|> List.head() ?? 0");
    expect(maybe).toContain("The right-hand side of `??` runs only on `None`");

    const result = section(stdlib, "## Result");
    expect(result).toContain("Prefer `r ?? 0`");

    const list = section(stdlib, "## List");
    expect(list).toContain("xs \\|> List.head() ?? 0");
    expect(list).toContain("xs \\|> List.nth(i) ?? 0");

    const map = section(stdlib, "## Map");
    expect(map).toContain("m \\|> Map.lookup(k) ?? 0");

    expect(stdlib).not.toMatch(/(^|[^?])\? (0|fallback|JsonNull)\b/m);
  });

  test("README teaches propagation and ?? fallback and migrates the example", () => {
    expect(readme).toContain("`?` propagates");
    expect(readme).toContain("`??` supplies the fallback");
    expect(readme).toContain("List.head() ?? 0");
    expect(readme).not.toMatch(/(^|[^?])\? (0|fallback|JsonNull)\b/m);
  });

  test("examples/sc.mnd is migrated and formatting examples avoid x ? 0", () => {
    expect(stringCalc).toContain("?? 0");
    expect(stringCalc).not.toMatch(/(^|[^?])\? (0|fallback|JsonNull)\b/m);
    expect(formatting).not.toContain("`x ? 0`");
    expect(formatting).toContain("`x ?? 0`");
  });
});

describe("LANG-06 migration (AC10)", () => {
  const entry = section(migration, "## LANG-06 ");

  test("explains the one-line rewrite and the error-propagation upgrade", () => {
    expect(entry).toContain("**Was.**");
    expect(entry).toContain("**Is.**");
    expect(entry).toContain("**Codemod.**");
    expect(entry).toContain("**Edition.**");
    expect(entry).toContain("`? 0` → `?? 0`");
    expect(entry).toContain("supplies the default");
    expect(entry).toContain("propagation");
    expect(entry).toContain("E_TYPE_QUESTION_RETURN");
    expect(entry).toContain("Result.map-error");
    expect(entry).toContain("TOOL-12");
    expect(entry).toContain("2027");
    expect(entry).toContain("0.6.0");
  });
});
