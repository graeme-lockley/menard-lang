import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const decisions = read("docs/decisions.md");
const spec = read("docs/menard-spec.md");
const syntax = read("docs/syntax.md");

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
