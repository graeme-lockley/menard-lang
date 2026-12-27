import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { section } from "./harness.ts";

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

describe("LANG-08 docs", () => {
  test("guide Values and functions states the eight bound and direct-call exemption", () => {
    const values = flat(section(guide, "## Values and functions"));
    expect(values).toContain("A `fn` takes at most eight parameters.");
    expect(values).toContain(
      "A call through a closure value — an anonymous `fn`, a named local function, a local alias, or a record field — takes at most eight arguments.",
    );
    expect(values).toContain("More than eight parameters or arguments is `E_TYPE_CLOSURE_ARITY`.");
    expect(values).toContain(
      "A named top-level `defn` called directly is exempt: it may take and receive more than eight arguments.",
    );
    expect(values).toContain("Constructor applications are exempt too.");
  });

  test("spec §2.6 carries the normative parameter/argument distinction", () => {
    const closures = flat(section(spec, "### 2.6 Closures"));
    expect(closures).toContain("**Eight-argument limit.**");
    expect(closures).toContain(
      "A `fn` takes at most eight parameters; a parameter list with more is `E_TYPE_CLOSURE_ARITY`, reported at the ninth parameter.",
    );
    expect(closures).toContain("a named local function");
    expect(closures).toContain("a local alias");
    expect(closures).toContain(
      "a closure stored in a record and applied through a projection",
    );
    expect(closures).toContain(
      "a function value imported through a module alias or re-export",
    );
    expect(closures).toContain(
      "takes at most eight arguments; a call with more is `E_TYPE_CLOSURE_ARITY` at the ninth argument instead of `E_TYPE_ARITY`, while its arguments are still inferred.",
    );
    expect(closures).toContain(
      "Named local functions are checked before closure conversion, so empty-capture lifting does not bypass the limit.",
    );
    expect(closures).toContain(
      "A named top-level `defn` is not a closure: a direct call to it is exempt and may take and receive more than eight arguments.",
    );
    expect(closures).toContain(
      "Constructor applications (variant payload fields) are exempt even with more than eight payload arguments, and `print`/`println` variadics keep their existing handling.",
    );
    expect(closures).toContain(
      "Exactly eight parameters and exactly eight arguments remain valid.",
    );
  });

  test("syntax §2.1 and §8 state the same bounds and lowering backstop", () => {
    const functions = flat(
      section(syntax, "### 2.1 Function declarations and function values"),
    );
    expect(functions).toContain(
      "A `fn` takes at most eight parameters and a call through a closure value takes at most eight arguments; more is `E_TYPE_CLOSURE_ARITY`.",
    );
    expect(functions).toContain(
      "A named top-level `defn` called directly is exempt and may take and receive more than eight arguments; constructor applications are exempt too.",
    );
    expect(functions).toContain(
      "A named local function that captures nothing is lifted to a direct call, but it is still a closure for the eight-parameter and eight-argument limits (more is `E_TYPE_CLOSURE_ARITY`).",
    );
    expect(functions).toContain(
      "at most eight parameters and eight arguments on the heap-closure apply path",
    );

    const lowering = flat(section(syntax, "## 8. Lowering"));
    expect(lowering).toContain(
      "An anonymous `fn`, and any function that captures a name, stays a heap closure and an indirect call via `mn_apply_0`…`mn_apply_8`.",
    );
    expect(lowering).toContain(
      "A `fn` takes at most eight parameters and a closure application takes at most eight arguments; more is `E_TYPE_CLOSURE_ARITY`.",
    );
    expect(lowering).toContain(
      "A direct call to a named top-level `defn` is exempt and may take and receive more than eight arguments.",
    );
    expect(lowering).toContain("Constructor applications are exempt as well.");
  });

  test("decisions records permanent eight, the fixed ABI, and deferred phase 2", () => {
    const anchor = '<a id="d-2026-12-30-lang-08" name="d-2026-12-30-lang-08"></a>';
    const heading =
      "## 2026-12-30 — Heap closures keep a permanent eight-argument limit (LANG-08)";
    expect(decisions).toContain(anchor);
    expect(decisions).toContain(heading);
    expect(decisions).toContain("**Status:** current");

    const entry = flat(datedEntry(decisions, heading));
    expect(entry).toContain("permanently at eight");
    expect(entry).toContain(
      "the fixed `mn_apply_0` through `mn_apply_8` closure apply ABI",
    );
    expect(entry).toContain(
      "Phase 2 (raising it to 16 or moving to a vector-call ABI) is not taken in this defect fix.",
    );
    expect(entry).toContain("### Rejected");
    expect(entry).toContain("Raising the limit to 16");

    expect(decisions).toMatch(
      /\| types \| \[2026-12-30 — Heap closures keep a permanent eight-argument limit \(LANG-08\)\]\(#d-2026-12-30-lang-08\) \|/,
    );
    const topicTypes = section(decisions, "### types");
    expect(topicTypes).toContain(
      "- [2026-12-30 — Heap closures keep a permanent eight-argument limit (LANG-08)](#d-2026-12-30-lang-08)",
    );
  });
});
