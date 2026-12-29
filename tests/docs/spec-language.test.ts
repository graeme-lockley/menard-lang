import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { section } from "./harness.ts";

const root = join(import.meta.dir, "..", "..");
const spec = readFileSync(join(root, "docs/menard-spec.md"), "utf8");
const syntax = readFileSync(join(root, "docs/syntax.md"), "utf8");
const formatting = readFileSync(join(root, "docs/formatting.md"), "utf8");
const flat = (s: string) => s.replace(/\s+/g, " ");

const types = flat(section(spec, "### 2.3 Types"));
const control = flat(section(spec, "### 2.4 Control flow"));
const forms = flat(section(spec, "### 2.5 The complete special-form set"));
const closures = flat(section(spec, "### 2.6 Closures"));
const notes = flat(section(spec, "### 2.10 Semantics notes"));

test("spec §2.3-§2.10 rules for defer, ?, nullary, generalization and closure arity", () => {
  // LANG-15: defer is LIFO on structured exits and never runs on panic/exit.
  for (const phrase of [
    "`defer` runs on structured exits, not on `panic` or `exit`",
    "The stack runs LIFO when the block exits normally, by `return`, by `recur`, or on task cancellation",
    "`panic` and `exit` skip pending cleanups, and a panicking cleanup stops later ones",
    "Because the cleanup reads its captures at exit time, a `Ref` it closes over is seen with its exit-time value",
    "`defer` | block-scoped cleanup, LIFO on block exit",
  ]) {
    expect(notes + " " + control).toContain(phrase);
  }
  for (const phrase of [
    "`defer` is statement-only",
    "A top-level `defer` is a reader parse error, `E_PARSE` with message `expected an expression`",
    "Each block has its own defer stack",
    "A block's stack runs last-in-first-out — LIFO — when the block exits normally, when `return` exits it, and when `recur` exits the loop-body block(s)",
    "When the current task is cancelled — including while it is parked inside a block — the remaining cleanups of every active defer scope run in LIFO order",
    "`panic` and `exit` terminate the process without running any pending `defer` cleanup, in both hosts",
    "If a cleanup itself panics, the panic propagates and later cleanups do not run",
  ]) {
    expect(forms).toContain(phrase);
  }

  // LANG-06: ? propagates and ?? defaults; both are normative in §2.4/§2.5.
  for (const phrase of [
    "`?` and `??` are normative",
    "`expr ?` is postfix unary and binds tighter than every infix operator, including `|>`",
    "`expr ?? default` is binary, right-associative at precedence 0, and looser than `|>`",
    "`??` supplies a default and has no return-type requirement",
    "On `Err` the error payload is discarded, and the right operand is evaluated only on `None`/`Err`",
    "`?` requires the enclosing function's return type `rt`",
    "error types unified **exactly** (`e` with `e_ret`); there is no implicit error conversion",
    "early-returns `Err(e)` of type `rt`",
    "emits `E_TYPE_QUESTION_RETURN`",
    "A rejected `?` never reaches the emitter",
  ]) {
    expect(control + " " + forms).toContain(phrase);
  }
  expect(forms).toContain(
    "both are core forms `(? expr)` and `(?? expr default)` until typechecking",
  );
  expect(forms).toContain("The fallback runs only on `None`/`Err` (its payload discarded), and the left side is evaluated once.");

  // LANG-07: bare nullary constructors are values; calls are rejected.
  expect(types).toContain("Nullary constructors are values, not functions.");
  expect(types).toContain("`None`, `Red`, `Empty`");
  expect(types).toContain("`E_TYPE_NULLARY_CALL`");
  expect(types).toContain("A constructor with a payload is applied in call syntax, `Some(1)`");
  expect(forms).toContain("**Nullary constructors are values.**");
  expect(forms).toContain("is a first-class value spelled by its bare name with no parentheses");
  expect(forms).toContain("the call form `None()` is `E_TYPE_NULLARY_CALL`");
  expect(forms).toContain("Constructor patterns use the same bare spelling for nullary constructors");

  // LANG-11: explicit-parameter locals generalize; ordinary lets do not.
  for (const phrase of [
    "top-level and explicit-parameter local functions generalize; ordinary local lets do not",
    "`let f[a](x: a) -> a = x` binds the declared scheme and instantiates it on each use",
    "an ordinary local `let f = fn (x) = x` is monomorphic",
    "There is no implicit let-generalization and no Hindley–Milner inference",
    "the value restriction: only syntactic values — never calls such as `ref([])` — may be generalized",
  ]) {
    expect(types).toContain(phrase);
  }

  // LANG-08: closure arity limit of eight.
  expect(closures).toContain("**Eight-argument limit.**");
  expect(closures).toContain("A `fn` takes at most eight parameters; a parameter list with more is `E_TYPE_CLOSURE_ARITY`, reported at the ninth parameter.");
  expect(closures).toContain("takes at most eight arguments; a call with more is `E_TYPE_CLOSURE_ARITY` at the ninth argument instead of `E_TYPE_ARITY`");
  expect(closures).toContain("A named top-level `defn` is not a closure: a direct call to it is exempt and may take and receive more than eight arguments.");
  expect(closures).toContain("Constructor applications (variant payload fields) are exempt even with more than eight payload arguments");
});

test("cond preservation is documented", () => {
  const condSection = flat(section(syntax, "### 5.1 `cond` and `if`"));
  expect(condSection).toContain("The reader keeps `cond` and `if` as distinct forms");
  expect(condSection).toContain(
    "desugar lowers both to the nested four-element `(if test then else)`",
  );
  expect(flat(section(syntax, "Two facts about conditionals"))).toContain(
    "The reader keeps `cond` and `if` as distinct forms; desugar lowers both to a nested `(if test then else)`",
  );
  const indentation = flat(section(formatting, "## Indentation"));
  expect(indentation).toContain("`cond` round-trips as `cond` and `if` round-trips as `if`");
  expect(indentation).toContain(
    "the formatter never rewrites `if` to `cond`, `cond` to `if`, or `when` to `if`",
  );
});

test("cond canonical choice is documented", () => {
  const indentation = flat(section(formatting, "## Indentation"));
  expect(indentation).toContain(
    "`cond` is canonical for a multi-arm laid-out conditional",
  );
  expect(indentation).toContain("including a chain of two or more tests");
  expect(indentation).toContain("an inline single-test `if` stays `if`");
  expect(indentation).toContain("`mn fmt` preserves the form it reads");
  expect(formatting).not.toMatch(/cond-migrate|one-shot|migration tool/);
});
