import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { diagnose, run } from "../../../host/src/interp/index.ts";
import { formatDiagnostics } from "../../../host/src/diagnostic/index.ts";

const ROOT = join(import.meta.dir, "../../..");

describe("typer", () => {
  test("type mismatch reports E_TYPE_MISMATCH with span", () => {
    const src = `let f(x: Int) -> Int =
  "nope"`;
    const diags = diagnose(src);
    expect(diags.length).toBeGreaterThan(0);
    expect(diags.some((d) => d.code === "E_TYPE_MISMATCH")).toBe(true);
    expect(diags[0]!.category).toBe("type");
    const formatted = formatDiagnostics(diags, src, "t.mnd");
    expect(formatted).toContain("error[E_TYPE_MISMATCH]");
    expect(formatted).toContain("t.mnd:");
  });

  test("coalesce on an Int is a type error", () => {
    const diags = diagnose("1 ?? 0");
    expect(diags.length).toBeGreaterThan(0);
    expect(diags.some((d) => d.code === "E_TYPE_MISMATCH")).toBe(true);
  });

  test("coalesce defaults on Maybe and Result and requires matching types", () => {
    const src = `let a = Some(5) ?? 0
let b = Ok(7) ?? 0
let c = Err("x") ?? 3
let d = None ?? 4
a + b + c + d`;
    expect(diagnose(src)).toEqual([]);
    const diags = diagnose('let f() -> Int =\n  Some(1) ?? "x"');
    expect(diags.some((d) => d.code === "E_TYPE_MISMATCH")).toBe(true);
  });

  test("question propagates through Maybe and Result return types", () => {
    const src = `let f(x: Maybe Int) -> Maybe Int {
  let n = x ?
  Some(n + 1)
}
let g(r: Result Int Str) -> Result Int Str {
  let n = r ?
  Ok(n + 1)
}
let h() -> Result Int Str {
  let n = Ok(4) ?
  Ok(n)
}`;
    expect(diagnose(src)).toEqual([]);
  });

  test("question return context nests across scopes and lambdas", () => {
    const valid = `let wrap(n: Int) -> Maybe Int = Some(n)
let f = fn (x: Maybe Int) -> Maybe Int = wrap(x ?)
let g(x: Maybe Int) -> Maybe Int =
  match (x)
    | Some(v) -> wrap(Some(v) ?)
    | None -> None
let outer(x: Maybe Int) -> Maybe Int {
  let inner(y: Maybe Int) -> Maybe Int =
    Some(y ?)
  inner(x)
}`;
    expect(diagnose(valid)).toEqual([]);

    const nested = `let outer(x: Maybe Int) -> Maybe Int {
  let inner(y: Maybe Int) -> Int =
    y ?
  let n = x ?
  Some(n)
}`;
    const diags = diagnose(nested);
    expect(diags.filter((d) => d.code === "E_TYPE_QUESTION_RETURN")).toHaveLength(1);
    expect(diags[0]!.help).toContain("this function returns Int");

    const lambda = `let outer(x: Maybe Int) -> Maybe Int {
  let g = fn (y: Maybe Int) -> Int = y ?
  Some(1)
}`;
    const ldiags = diagnose(lambda);
    expect(ldiags.filter((d) => d.code === "E_TYPE_QUESTION_RETURN")).toHaveLength(1);
    expect(ldiags[0]!.help).toContain("this function returns Int");
  });

  test("question negative fixtures pin span, code, message and help", () => {
    const cases = [
      {
        path: "tests/negative/bad-ques-return.mnd",
        code: "E_TYPE_QUESTION_RETURN",
        message: "? requires a function returning Maybe or Result, but this function returns Int",
        help: "this function returns Int; change its return type to Maybe or Result, or handle the value with ?? or match",
        span: { start: 19, end: 28 },
      },
      {
        path: "tests/negative/bad-ques-error-type.mnd",
        code: "E_TYPE_QUESTION_RETURN",
        message: "? propagates (Result Int Bool), but this function returns (Result Int Str)",
        help: "this function returns (Result Int Str); match the return type to the ? operand, or convert a Result error with Result.map-error",
        span: { start: 56, end: 59 },
      },
      {
        path: "tests/negative/bad-ques-in-main.mnd",
        code: "E_TYPE_QUESTION_RETURN",
        message: "? requires a function returning Maybe or Result, but this function returns Int",
        help: "this function returns Int; change its return type to Maybe or Result, or handle the value with ?? or match",
        span: { start: 22, end: 31 },
      },
    ] as const;
    for (const c of cases) {
      const src = readFileSync(join(ROOT, c.path), "utf8");
      const diags = diagnose(src, { path: c.path });
      expect(diags).toHaveLength(1);
      expect(diags[0]!.code).toBe(c.code);
      expect(diags[0]!.message).toBe(c.message);
      expect(diags[0]!.help).toBe(c.help);
      expect(diags[0]!.span.start).toBe(c.span.start);
      expect(diags[0]!.span.end).toBe(c.span.end);
    }
  });

  test("question on a non-container operand is a type mismatch", () => {
    const diags = diagnose("let f() -> Maybe Int {\n  let n = 1 ?\n  Some(n)\n}");
    expect(diags.some((d) => d.code === "E_TYPE_MISMATCH")).toBe(true);
    expect(diags.every((d) => d.code !== "E_TYPE_QUESTION_RETURN")).toBe(true);
  });

  test("unbound variable", () => {
    const diags = diagnose("x + 1");
    expect(diags.some((d) => d.code === "E_TYPE_UNBOUND")).toBe(true);
  });

  test("if requires Bool", () => {
    const diags = diagnose("if (1) -> 2 | 3");
    expect(diags.some((d) => d.code === "E_TYPE_MISMATCH")).toBe(true);
  });

  test("non-exhaustive match names missing ctor", () => {
    const src = `type T =
  | A
  | B

let f(x: T) -> Int =
  match (x)
    | A -> 1`;
    const diags = diagnose(src);
    expect(diags.some((d) => d.code === "E_TYPE_EXHAUSTIVE")).toBe(true);
    expect(diags.find((d) => d.code === "E_TYPE_EXHAUSTIVE")!.message).toContain("B");
  });

  test("show rejects Ref", () => {
    const src = `let f() -> Str =
  show(ref(1))`;
    const diags = diagnose(src);
    expect(diags.some((d) => d.code === "E_TYPE_SHOWABLE")).toBe(true);
  });

  test("show rejects StringBuffer", () => {
    const src = `let f(sb: StringBuffer) -> Str =
  show(sb)`;
    const diags = diagnose(src);
    expect(diags.some((d) => d.code === "E_TYPE_SHOWABLE")).toBe(true);
  });

  test("show rejects Fn", () => {
    const src = `let f(g: (Int) -> Int) -> Str =
  show(g)`;
    const diags = diagnose(src);
    expect(diags.some((d) => d.code === "E_TYPE_SHOWABLE")).toBe(true);
  });

  test("print rejects non-showable Ref", () => {
    const diags = diagnose("print(ref(1))");
    expect(diags.some((d) => d.code === "E_TYPE_SHOWABLE")).toBe(true);
  });

  test("built-in constructors typecheck as expressions", () => {
    const cases = ["None", "Some(1)", "Ok(1)", 'Err("e")', "Nil", "Cons(1, Nil)"];
    for (const src of cases) {
      const diags = diagnose(src);
      expect(diags).toEqual([]);
    }
  });

  test("built-in constructors in typed defn bodies", () => {
    const src = `let f(n: Int) -> List Int =
  Cons(n, Nil)
let g(n: Int) -> Maybe Int =
  Some(n)
let h(n: Int) -> Result Int Str =
  Ok(n)
f(1)`;
    const diags = diagnose(src);
    expect(diags).toEqual([]);
  });

  test("loop/recur sum-to typechecks (spec §2.4)", () => {
    const src = `let sum-to(n: Int) -> Int =
  loop (i = 0, acc = 0)
    if (i > n) -> acc | recur(i + 1, acc + i)
sum-to(10)`;
    const diags = diagnose(src);
    expect(diags).toEqual([]);
  });

  test("recur arity must match loop bindings", () => {
    const src = `let bad(n: Int) -> Int =
  loop (i = 0)
    if (i > n) -> i | recur(i + 1, 0)`;
    const diags = diagnose(src);
    expect(diags.some((d) => d.code === "E_TYPE_ARITY" || d.code === "E_TYPE_RECUR")).toBe(
      true,
    );
  });

  test("recur outside loop is an error", () => {
    const diags = diagnose("recur(1)");
    expect(diags.some((d) => d.code === "E_TYPE_RECUR")).toBe(true);
  });

  test("sequential let in defn body scopes over later forms", () => {
    const src = `let f(n: Int) -> Int {
  let i = ref(n)
  set!(i, deref(i) + 1)
  deref(i)
}
f(41)`;
    const diags = diagnose(src);
    expect(diags).toEqual([]);
  });

  test("count-down (spec §2.4) typechecks", () => {
    const src = `let count-down(n: Int) -> Unit {
  let i = ref(n)
  while (deref(i) > 0) {
    print(deref(i))
    set!(i, deref(i) - 1)
  }
}
count-down(0)`;
    const diags = diagnose(src);
    expect(diags).toEqual([]);
  });

  test("top-level sequential let scopes over later forms", () => {
    const diags = diagnose("let x = 40\nx + 2");
    expect(diags).toEqual([]);
  });

  test("forward reference to later defn typechecks", () => {
    const src = `let g(n: Int) -> Int =
  mk(n)
let mk(n: Int) -> Int =
  n + 1
g(3)`;
    const diags = diagnose(src);
    expect(diags).toEqual([]);
  });

  test("mutual recursion typechecks", () => {
    const src = `let ev[a](x: a) -> Bool =
  od(x)
let od[a](x: a) -> Bool =
  ev(x)`;
    const diags = diagnose(src);
    expect(diags).toEqual([]);
  });

  test("local explicit-parameter function instantiates per use", () => {
    const src = `let main() -> Str {
  let id[a](x: a) -> a = x
  let n = id(1)
  let s = id("s")
  if (n + 1 == 2 && s == "s") -> "ok" | "bad"
}
main()`;
    expect(diagnose(src)).toEqual([]);
    const r = run(src);
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "str") {
      expect(new TextDecoder().decode(r.value.bytes)).toBe("ok");
    }
  });

  test("nested local polymorphic functions", () => {
    const src = `let make() -> (Int) -> Int {
  let id[a](x: a) -> a = x
  id
}
let main() -> Int {
  let id[a](x: a) -> a = x
  let twice[b](f: (b) -> b, x: b) -> b = f(f(x))
  twice(id, make()(40)) + 1
}
main()`;
    expect(diagnose(src)).toEqual([]);
    const r = run(src);
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(41n);
  });

  test("ordinary local let stays monomorphic", () => {
    const src = `let main() -> Unit {
  let f = fn (x) = x
  let s = f("s")
  let n = f(1)
  ()
}
main()`;
    const diags = diagnose(src);
    expect(diags).toHaveLength(1);
    expect(diags[0]!.code).toBe("E_TYPE_MISMATCH");
    expect(diags[0]!.message).toBe("expected Int, found Str");
    expect(diags[0]!.span).toEqual({ start: 71, end: 72 });
    expect(diags[0]!.help).toBe("change the expression to match the expected type");
  });

  test("ref is never generalized", () => {
    const src = `let main() -> Unit {
  let r = ref([])
  set!(r, [1])
  set!(r, ["s"])
}
main()`;
    const diags = diagnose(src);
    expect(diags.length).toBeGreaterThan(0);
    expect(diags.every((d) => d.code === "E_TYPE_MISMATCH")).toBe(true);
    expect(diags[0]!.message).toBe("expected Str, found Int");
  });
});

describe("pipeline diagnose", () => {
  test("syntax error stops before type", () => {
    const diags = diagnose("(a");
    expect(diags).toHaveLength(1);
    expect(diags[0]!.category).toBe("syntax");
  });

  test("casing error", () => {
    const diags = diagnose("let Foo() -> Int = 1");
    expect(diags.some((d) => d.category === "casing")).toBe(true);
  });
});

describe("run", () => {
  test("evaluates arithmetic", () => {
    const r = run("2 + 3");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.tag).toBe("int");
      if (r.value.tag === "int") expect(r.value.value).toBe(5n);
    }
  });

  test("division by zero panics", () => {
    const r = run("1 / 0");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.kind).toBe("panic");
  });

  test("defn and call", () => {
    const src = `let add1(n: Int) -> Int =
  n + 1
add1(41)`;
    const r = run(src);
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(42n);
  });

  test("closures", () => {
    const src = `let adder(n: Int) -> (Int) -> Int =
  fn (m) = n + m
adder(10)(7)`;
    const r = run(src);
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(17n);
  });

  test("ref mutation", () => {
    const src = `{
  let r = ref(1)
  set!(r, 2)
  deref(r)
}`;
    const r = run(src);
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(2n);
  });

  test("match variants", () => {
    const src = `type Tree =
  | Leaf(Int)
  | Empty

let sz(t: Tree) -> Int =
  match (t)
    | Empty -> 0
    | Leaf(_) -> 1
sz(Leaf(9))`;
    const r = run(src);
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(1n);
  });

  test("built-in constructors evaluate", () => {
    const cases: { src: string; ctor: string }[] = [
      { src: "None", ctor: "None" },
      { src: "Some(1)", ctor: "Some" },
      { src: "Ok(1)", ctor: "Ok" },
      { src: 'Err("e")', ctor: "Err" },
      { src: "Nil", ctor: "Nil" },
      { src: "Cons(1, Nil)", ctor: "Cons" },
    ];
    for (const { src, ctor } of cases) {
      const r = run(src);
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.value.tag).toBe("variant");
        if (r.value.tag === "variant") expect(r.value.ctor).toBe(ctor);
      }
    }
  });

  test("loop/recur sum-to evaluates", () => {
    const src = `let sum-to(n: Int) -> Int =
  loop (i = 0, acc = 0)
    if (i > n) -> acc | recur(i + 1, acc + i)
sum-to(10)`;
    const r = run(src);
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(55n);
  });

  test("sequential let in defn body evaluates", () => {
    const src = `let f(n: Int) -> Int {
  let i = ref(n)
  set!(i, deref(i) + 1)
  deref(i)
}
f(41)`;
    const r = run(src);
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(42n);
  });

  test("count-down (spec §2.4) evaluates", () => {
    const src = `let count-down(n: Int) -> Unit {
  let i = ref(n)
  while (deref(i) > 0) {
    print(deref(i))
    set!(i, deref(i) - 1)
  }
}
count-down(0)`;
    const r = run(src);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.tag).toBe("unit");
  });

  test("top-level sequential let evaluates", () => {
    const r = run("let x = 40\nx + 2");
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(42n);
  });

  test("forward reference to later defn evaluates", () => {
    const src = `let g(n: Int) -> Int =
  mk(n)
let mk(n: Int) -> Int =
  n + 1
g(3)`;
    const r = run(src);
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(4n);
  });

  test("mutual recursion evaluates with base case", () => {
    const src = `let is-even(n: Int) -> Bool =
  if (n == 0) -> true | is-odd(n - 1)
let is-odd(n: Int) -> Bool =
  if (n == 0) -> false | is-even(n - 1)
is-even(4)`;
    const r = run(src);
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "bool") expect(r.value.value).toBe(true);
  });

  test("a record may mention itself", () => {
    const src = `record Env {
  parent: Maybe Env
  n: Int
}
let leaf() -> Env =
  Env(None, 1)
leaf()`;
    const diags = diagnose(src);
    expect(diags).toEqual([]);
  });

  test("two types in one file may mention each other", () => {
    const src = `type Expr =
  | Num(Int)
  | Call(Stmt)
type Stmt =
  | S(Expr)
let f(e: Expr) -> Int =
  match (e)
    | Num(n) -> n
    | Call(S(Num(n))) -> n
    | Call(S(Call(_))) -> 0
f(Num(3))`;
    const r = run(src);
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(3n);
  });

  test("a second definition of a type is an error", () => {
    const src = `type Color =
  | Red
type Color =
  | Blue`;
    const diags = diagnose(src);
    expect(diags.some((d) => d.code === "E_TYPE_DUPLICATE")).toBe(true);
  });

  test("named record pattern binds the named fields", () => {
    const src = `record Span {
  start: Int
  end: Int
  line: Int
}
let line-of(sp: Span) -> Int =
  match (sp)
    | Span { line } -> line
line-of(Span(1, 4, 9))`;
    const r = run(src);
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(9n);
  });

  test("unknown record field is a type error", () => {
    const src = `record Span {
  start: Int
}
let f(sp: Span) -> Int =
  match (sp)
    | Span { missing } -> missing
f(Span(1))`;
    const diags = diagnose(src);
    expect(diags.some((d) => d.code === "E_TYPE_UNBOUND")).toBe(true);
  });

  test("duplicate record field is an error", () => {
    const src = `record Span {
  start: Int
  end: Int
}
let f(sp: Span) -> Int =
  match (sp)
    | Span { start, start } -> start
f(Span(1, 2))`;
    const diags = diagnose(src);
    expect(diags.length).toBeGreaterThan(0);
  });

  test("a named pattern on a variant is a type error", () => {
    const src = `type Color =
  | Red
let f(c: Color) -> Int =
  match (c)
    | Color { n } -> n
f(Red)`;
    const diags = diagnose(src);
    expect(diags.some((d) => d.code === "E_TYPE_MISMATCH")).toBe(true);
  });

  test("match on two lists", () => {
    const src = `let same-len(xs: List Int, ys: List Int) -> Bool =
  match (xs, ys)
    | ([], []) -> true
    | (_ :: xt, _ :: yt) -> same-len(xt, yt)
    | (_, _) -> false
same-len(Cons(1, Nil), Cons(2, Nil))`;
    const r = run(src);
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "bool") expect(r.value.value).toBe(true);
  });

  test("non-exhaustive multi-value match is an error", () => {
    const src = `let f(xs: List Int, ys: List Int) -> Int =
  match (xs, ys)
    | ([], []) -> 0
f(Nil, Nil)`;
    const diags = diagnose(src);
    expect(diags.some((d) => d.code === "E_TYPE_EXHAUSTIVE")).toBe(true);
  });

  test("multi-value match guard", () => {
    const src = `let f(xs: List Int, ys: List Int) -> Int =
  match (xs, ys)
    | (x :: _, y :: _) when x == y -> 1
    | (_, _) -> 0
f(Cons(1, Nil), Cons(1, Nil))`;
    const r = run(src);
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(1n);
  });

  test("tuple literal, projection, and product type", () => {
    const src = `let make() -> Int * Str =
  (1, "a")
let p = make()
p.1`;
    const r = run(src);
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(1n);
  });

  test("tuple pattern in match, let, and params", () => {
    const src = `let swap((a, b): Int * Str) -> Str * Int =
  (b, a)
let (x, y) = swap((1, "z"))
match ((x, y))
  | (s, n) -> n
`;
    const r = run(src);
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(1n);
  });

  test("multi-scrutinee match does not require a product", () => {
    const src = `let f(xs: List Int, ys: List Int) -> Int =
  match (xs, ys)
    | ([], []) -> 0
    | (_, _) -> 1
f(Nil, Nil)`;
    expect(diagnose(src)).toEqual([]);
  });

  test("rejects .0 and a trailing star in a product type", () => {
    expect(diagnose("(1, 2).0").some((d) => d.code === "E_PARSE" || d.code === "E_TYPE_UNBOUND")).toBe(true);
    expect(diagnose(`let f() -> Int * =\n  (1, 2)`).length).toBeGreaterThan(0);
  });

  test("annotated lambda and expected-type projection", () => {
    const annotated = `let f = fn (p: Str * Int) -> Int =
  p.2
f(("a", 3))`;
    const r = run(annotated);
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(3n);

    const expected = `let fold(f: (Int, Str * Int) -> Int, acc: Int, p: Str * Int) -> Int =
  f(acc, p)
fold(fn (a, p) = a + p.2, 0, ("a", 4))`;
    const r2 = run(expected);
    expect(r2.ok).toBe(true);
    if (r2.ok && r2.value.tag === "int") expect(r2.value.value).toBe(4n);
  });

  test("fn param patterns", () => {
    const src = `let g(f: (Int * Int) -> Int) -> Int =
  f((1, 2))
g(fn ((x, y)) = x + y)`;
    const r = run(src);
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(3n);
  });

  test("coalesce on Result defaults like Maybe", () => {
    const src = `let a = Ok(7) ?? 0
let b = Err("x") ?? 3
a + b`;
    const r = run(src);
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(10n);
  });

  test("mixed fn annotations are a parse error", () => {
    const diags = diagnose("fn (x: Int, y) -> Int = x");
    expect(diags.some((d) => d.code === "E_PARSE")).toBe(true);
  });
});
