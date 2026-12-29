import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expectCompiles, fences, section } from "./harness.ts";

const root = join(import.meta.dir, "..", "..");
const guide = readFileSync(join(root, "docs/guide.md"), "utf8");
const spec = readFileSync(join(root, "docs/menard-spec.md"), "utf8");
const syntax = readFileSync(join(root, "docs/syntax.md"), "utf8");
const decisions = readFileSync(join(root, "docs/decisions.md"), "utf8");

const flat = (s: string) => s.replace(/\s+/g, " ");

function datedEntry(md: string, heading: string): string {
  const start = md.indexOf(heading);
  expect(start).toBeGreaterThanOrEqual(0);
  const bodyStart = start + heading.length;
  const rest = md.slice(bodyStart);
  const next = rest.search(/\n(?:<a id=|## \d{4}-\d{2}-\d{2} )/);
  return md.slice(start, next >= 0 ? bodyStart + next : md.length);
}

describe("LANG-05 docs", () => {
  test("guide Values and functions states expected-type propagation, limits and ambiguity", () => {
    const values = flat(section(guide, "## Values and functions"));
    expect(values).toContain(
      "When an unannotated `fn` is passed as an argument, the checker infers and unifies the call's non-lambda arguments first, then checks the deferred `fn` against the callee's expected function type.",
    );
    expect(values).toContain(
      "Propagation is one call site deep after non-lambda arguments are solved",
    );
    expect(values).toContain(
      "does not reach through `if`/`match` branches that return unannotated lambdas",
    );
    expect(values).toContain("`E_TYPE_AMBIGUOUS_LAMBDA`");
  });

  test("guide Values and functions has a compiling lambda projection example", () => {
    const values = section(guide, "## Values and functions");
    const example = fences(values).find(
      (f) =>
        f.lang === "menard-fragment" &&
        f.body.includes("record User") &&
        f.body.includes("users |> List.map(fn (u) = u.name)"),
    );
    expect(example).toBeDefined();
    expectCompiles(example!.body);
  });

  test("syntax §2.1 states the two-pass order, limits and ambiguity", () => {
    const functions = flat(
      section(syntax, "### 2.1 Function declarations and function values"),
    );
    expect(functions).toContain(
      "When an unannotated `fn` is passed as an argument, the checker first infers and unifies the call's non-lambda arguments with the instantiated parameter types, then checks each deferred lambda against the re-applied expected `Fn` type",
    );
    expect(functions).toContain(
      "Propagation is one call site deep after non-lambda arguments are solved",
    );
    expect(functions).toContain(
      "A projection on a still-open unannotated lambda parameter is `E_TYPE_AMBIGUOUS_LAMBDA` at the parameter",
    );
    expect(functions).toContain(
      "Annotated parameters and generic type parameters outside a lambda parameter keep `E_TYPE_MISMATCH`.",
    );
  });

  test("spec §2.3 carries the normative inference order, limits and diagnostic", () => {
    const types = flat(section(spec, "### 2.3 Types"));
    expect(types).toContain(
      "**Expected function types propagate into unannotated lambda parameters.**",
    );
    expect(types).toContain("Call-argument checking has two passes");
    expect(types).toContain(
      "deferred lambda arguments are then checked against the substituted expected `Fn` types",
    );
    expect(types).toContain(
      "Propagation is one call site deep after non-lambda arguments are solved",
    );
    expect(types).toContain(
      "does not reach a lambda passed through further higher-order calls, stored where no expected `Fn` type arrives, constrained only by an empty collection, or returned from an `if`/`match` branch",
    );
    expect(types).toContain("`E_TYPE_AMBIGUOUS_LAMBDA` at the parameter span");
    expect(types).toContain(
      "message `lambda parameter <name> has no known type` and help `annotate parameter <name> with its record or product type`",
    );
    expect(types).toContain(
      "Annotated parameters, generic type parameters outside a lambda parameter, and known non-record/non-product receivers keep `E_TYPE_MISMATCH`.",
    );
  });

  test("decisions records LANG-05 decision, why, rejected, limits and fixed point", () => {
    const anchor =
      '<a id="d-2026-12-29-lang-05" name="d-2026-12-29-lang-05"></a>';
    const heading =
      "## 2026-12-29 — Expected types propagate into lambda parameters (LANG-05)";
    expect(decisions).toContain(anchor);
    expect(decisions).toContain(heading);
    expect(decisions).toContain("**Status:** current");

    const entry = flat(datedEntry(decisions, heading));
    expect(entry).toContain("two passes");
    expect(entry).toContain("deferred");
    expect(entry).toContain("original index order");
    expect(entry).toContain("`E_TYPE_AMBIGUOUS_LAMBDA`");
    expect(entry).toContain("chained projection");
    expect(entry).toContain("### Why");
    expect(entry).toContain("### Rejected");
    expect(entry).toContain("### Limits");
    expect(entry).toContain("one call site deep");
    expect(entry).toContain("empty collection");
    expect(entry).toContain(
      "not through `if`/`match` branches that themselves return unannotated lambdas",
    );
    expect(entry).toContain(
      "projections used inside an `if` or `match` body",
    );
    expect(entry).toContain("`bc0 == bc1 == bc2`");

    expect(decisions).toMatch(
      /\| types \| \[2026-12-29 — Expected types propagate into lambda parameters \(LANG-05\)\]\(#d-2026-12-29-lang-05\) \|/,
    );
    const topicTypes = section(decisions, "### types");
    expect(topicTypes).toContain(
      "- [2026-12-29 — Expected types propagate into lambda parameters (LANG-05)](#d-2026-12-29-lang-05)",
    );
    expect(topicTypes).toContain(
      "- [2026-12-30 — Heap closures keep a permanent eight-argument limit (LANG-08)](#d-2026-12-30-lang-08)",
    );
  });
});
