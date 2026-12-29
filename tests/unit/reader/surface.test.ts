import { describe, expect, test } from "bun:test";
import { read, readAll, print, printAll, astEqual } from "../../../host/src/reader/index.ts";
import { lex } from "../../../host/src/reader/lex.ts";
import type { Ast } from "../../../host/src/reader/ast.ts";
import { typecheckForms } from "../../../host/src/type/check.ts";

function mustRead(src: string) {
  const r = read(src);
  if (!r.ok) throw new Error(`${r.error.message} @ ${r.error.span.start}`);
  return r.ast;
}

function mustAll(src: string) {
  const r = readAll(src);
  if (!r.ok) throw new Error(`${r.error.message} @ ${r.error.span.start}`);
  return r.forms;
}

function text(ast: Uint8Array): string {
  return new TextDecoder().decode(ast);
}

function sym(ast: ReturnType<typeof mustRead>): string {
  if (ast.tag !== "sym") throw new Error("expected sym");
  return new TextDecoder().decode(ast.name);
}

function headOf(ast: Ast): string | null {
  if (ast.tag !== "list" || ast.elems[0]?.tag !== "sym") return null;
  return new TextDecoder().decode(ast.elems[0].name);
}

describe("infix surface", () => {
  test("binding and test blocks put the opening brace after equals", () => {
    const source = `let value = {
  let inner = {
    41
  }
  inner + 1
}

test "block value" = {
  value == 42
}
`;
    const forms = mustAll(source);
    expect(text(printAll(forms))).toBe(source);
    expect(mustAll(text(printAll(forms))).every((f, i) => astEqual(f, forms[i]!))).toBe(true);
  });

  test("arithmetic lowers left-associative with precedence", () => {
    const a = mustRead("1 + 2 * 3");
    expect(text(print(a))).toBe("1 + 2 * 3");
    const again = mustRead(text(print(a)));
    expect(astEqual(a, again)).toBe(true);
    if (a.tag === "list") {
      const head = a.elems[0];
      expect(head && head.tag === "sym" ? new TextDecoder().decode(head.name) : "").toBe("+");
    }
  });

  test("calls, lists, and quotes", () => {
    const forms = mustAll(`
let pair(x: Int, y: Int) -> Int =
  f(x, [y, 1], 'red)
`);
    const form = forms[0]!;
    const body = form.tag === "list" ? form.elems[form.elems.length - 1]! : form;
    expect(text(print(body))).toBe('f(x, [y, 1], \'red)');
  });

  test("cond arms sit under the keyword and a missing else is unit", () => {
    const forms = mustAll(`
let sign(n: Int) -> Str =
  cond
    | n < 0 -> "negative"
    | n == 0 -> "zero"
    | else -> "positive"

let poke() -> Unit =
  if (ready) -> println("go")
`);
    const sign = forms[0]!;
    const poke = forms[1]!;
    expect(astEqual(mustAll(text(printAll(forms)))[0]!, sign)).toBe(true);
    if (poke.tag === "list") {
      const body = poke.elems.at(-1)!;
      if (body.tag === "list") {
        const els = body.elems[3]!;
        expect(els.tag).toBe("list");
        if (els.tag === "list") expect(els.elems.length).toBe(0);
      }
    }
  });

  test("cond prints as cond with arms under the keyword", () => {
    const forms = mustAll(`
let sign(n: Int) -> Str =
  cond
    | n < 0 -> "negative"
    | n == 0 -> "zero"
    | else -> "positive"
`);
    const printed = text(printAll(forms));
    expect(printed.startsWith("let sign(n: Int) -> Str =\n  cond\n")).toBe(true);
    expect(printed).toContain('    | n < 0 -> "negative"');
    expect(printed).toContain('    | n == 0 -> "zero"');
    expect(printed).toContain('    | else -> "positive"');
    expect(printed).not.toContain("if (");
    const again = mustAll(printed);
    expect(astEqual(again[0]!, forms[0]!)).toBe(true);
  });

  test("record, variant, and alias", () => {
    const forms = mustAll(`
record Counts {
  passed: Int
  failed: Int
}

type Tree[a] =
  | Empty
  | Leaf(a)
  | Node(Tree a, Tree a)

alias Ints = List Int
`);
    expect(forms.length).toBe(3);
    const again = mustAll(text(printAll(forms)));
    expect(forms.every((f, i) => astEqual(f, again[i]!))).toBe(true);
  });

  test("local explicit type parameters stay on the binder and round-trip", () => {
    const src = `let main() -> Int {
  let id[a](x: a) -> a = x
  id(1)
}
`;
    const canonical = `let main() -> Int {
  let id[a](x: a) -> a =
    x
  id(1)
}
`;
    const forms = mustAll(src);
    expect(text(printAll(forms))).toBe(canonical);
    const again = mustAll(text(printAll(forms)));
    expect(forms.every((f, i) => astEqual(f, again[i]!))).toBe(true);
    const body = forms[0]!.tag === "list" ? forms[0]!.elems.at(-1) : null;
    expect(body && headOf(body)).toBe("do");
    const binding = body && body.tag === "list" ? body.elems[1] : null;
    expect(binding && binding.tag === "list" && headOf(binding)).toBe("let");
    const binder = binding && binding.tag === "list" ? binding.elems[1] : null;
    expect(binder && binder.tag === "list" && headOf(binder)).toBe("id");
    const tparams = binder && binder.tag === "list" ? binder.elems[1] : null;
    expect(tparams && tparams.tag === "list" && tparams.kind).toBe("bracket");
  });

  test("a parameter-list let is legal below column 0", () => {
    const forms = mustAll(`
let outer() -> Int {
  let inner(n: Int) -> Int =
    n
  inner(1)
}
`);
    expect(forms.length).toBe(1);
    const form = forms[0];
    if (!form || form.tag !== "list") throw new Error("expected a list");
    const body = form.elems[form.elems.length - 1];
    if (!body) throw new Error("expected a body");
    expect(text(print(body))).toContain("fn (n: Int) -> Int");
  });

  test("a bar at the beginning of a line is not an if else", () => {
    const r = readAll(`
let f(n: Int) -> Int =
  if (n == 0) -> 1
  | 2
`);
    expect(r.ok).toBe(false);
  });

  test(":: is right-associative cons in expressions and patterns", () => {
    const expr = mustRead("1 :: 2 :: []");
    const again = mustRead(text(print(expr)));
    expect(astEqual(expr, again)).toBe(true);
    const forms = mustAll(`
let f(xs: List Int) -> Int =
  match (xs)
    | x :: xs -> x
    | [] -> 0
`);
    expect(astEqual(mustAll(text(printAll(forms)))[0]!, forms[0]!)).toBe(true);
  });

  test("named record patterns and multi-value match round-trip", () => {
    const forms = mustAll(`
let f(sp: Span, xs: List Int, ys: List Int) -> Int =
  match (sp)
    | Span { line, start } -> line
let g(xs: List Int, ys: List Int) -> Int =
  match (xs, ys)
    | ([], []) -> 0
    | (x :: xt, y :: yt) when x == y -> g(xt, yt)
    | (_, _) -> 1
`);
    expect(astEqual(mustAll(text(printAll(forms)))[0]!, forms[0]!)).toBe(true);
    const printed = text(printAll(forms));
    expect(printed).toContain("Span { line, start }");
    expect(printed).toContain("match (xs, ys)");
    expect(printed).toContain("when x == y");
  });

  test("|> is one token, needs whitespace, and an arm bar stays a bar", () => {
    const piped = lex(new TextEncoder().encode("a |> b"));
    expect(piped.ok).toBe(true);
    if (piped.ok) expect(piped.toks.filter((t) => t.kind !== "eof").map((t) => t.text)).toEqual(["a", "|>", "b"]);
    expect(read("a|>b").ok).toBe(false);
    const arm = lex(new TextEncoder().encode("| n < 0 -> 1"));
    expect(arm.ok).toBe(true);
    if (arm.ok) {
      const ops = arm.toks.filter((t) => t.kind === "op").map((t) => t.text);
      expect(ops).toEqual(["|", "<", "->"]);
    }
  });

  test("|> binds looser than + and associates to the left", () => {
    const a = mustRead("a + b |> f(c) |> g(d)");
    expect(text(print(a))).toBe("a + b |> f(c) |> g(d)");
    expect(astEqual(mustRead(text(print(a))), a)).toBe(true);
    expect(headOf(a)).toBe("|>");
    if (a.tag === "list") {
      expect(headOf(a.elems[1]!)).toBe("|>");
      expect(headOf(a.elems[2]!)).toBe("g");
      const inner = a.elems[1]!;
      if (inner.tag === "list") expect(headOf(inner.elems[1]!)).toBe("+");
    }
    const looser = mustRead("a || b |> f(c)");
    expect(headOf(looser)).toBe("|>");
    if (looser.tag === "list") expect(headOf(looser.elems[1]!)).toBe("or");
  });

  test("operators need whitespace and bangs stay final", () => {
    const glued = read("a==b");
    expect(glued.ok).toBe(false);
    if (!glued.ok) {
      expect(glued.error.message).toBe("unexpected character");
      expect(glued.error.help).toBe("did you mean a == b?");
    }
    const ne = read("a!=b");
    expect(ne.ok).toBe(false);
    if (!ne.ok) {
      expect(ne.error.message).toBe("unexpected character");
      expect(ne.error.help).toBe("did you mean a != b?");
    }
    const bang = read("a!b");
    expect(bang.ok).toBe(false);
    if (!bang.ok) expect(bang.error.message).toContain("'!'");
  });

  test("printer spaces binary ops and preserves glued ident bytes", () => {
    const spaced = mustRead("1  +  2");
    expect(text(print(spaced))).toBe("1 + 2");
    const glued = mustRead("n+1");
    expect(text(print(glued))).toBe("n+1");
    const again = mustRead(text(print(glued)));
    expect(astEqual(glued, again)).toBe(true);
  });

  test("tabs in the indent are a lexical error", () => {
    const r = readAll("let f() -> Int =\n\t1\n");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toContain("tab");
  });

  test("unclosed delimiters say unclosed", () => {
    const r = readAll("let f() -> Int {\n  1\n");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.message).toContain("unclosed");
  });

  test("projection and qualified import round-trip", () => {
    const forms = mustAll(`
import "./lexer.mnd" as Lexer
import std/list as List
let n(p: Int) -> Int = (p + 1).fst
`);
    const printed = text(printAll(forms));
    expect(printed).toContain('import "./lexer.mnd" as Lexer');
    expect(printed).toContain("import std/list as List");
    expect(printed).toContain("(p + 1).fst");
    const again = mustAll(printed);
    expect(astEqual(forms[0]!, again[0]!)).toBe(true);
  });

  test("qualified type names round-trip", () => {
    const forms = mustAll(`
import std/json as Json
let f(j: Json.Json) -> Int = 0
`);
    const printed = text(printAll(forms));
    expect(printed).toContain("j: Json.Json");
    const again = mustAll(printed);
    expect(astEqual(forms[1]!, again[1]!)).toBe(true);
  });

  test("qualified constructor patterns round-trip", () => {
    const forms = mustAll(`
import std/json as Json
let f(j: Json.Json) -> Int =
  match (j)
    | Json.JsonFloat(x) -> 1
    | Json.JsonNull -> 0
    | _ -> 2
`);
    const printed = text(printAll(forms));
    expect(printed).toContain("Json.JsonFloat(x)");
    expect(printed).toContain("Json.JsonNull");
    const again = mustAll(printed);
    expect(astEqual(forms[1]!, again[1]!)).toBe(true);
  });

  test("a chained field is nested projection", () => {
    const a = mustRead("o.inner.n");
    expect(text(print(a))).toBe("o.inner.n");
    if (a.tag === "list" && a.elems[1]?.tag === "list") {
      const inner = a.elems[1];
      expect(inner.elems[0] && inner.elems[0].tag === "sym" ? new TextDecoder().decode(inner.elems[0].name) : "").toBe("project");
    }
  });

  test("kebab-case and glued signs stay one token", () => {
    expect(sym(mustRead("str-concat"))).toBe("str-concat");
    expect(sym(mustRead("std/list"))).toBe("std/list");
    const neg = mustRead("-3");
    expect(neg.tag).toBe("int");
    if (neg.tag === "int") expect(neg.value).toBe(-3n);
  });
});

describe("map literals and question", () => {
  function roundTrip(src: string) {
    const a = mustRead(src);
    const printed = text(print(a));
    const b = mustRead(printed);
    expect(astEqual(a, b)).toBe(true);
    expect(text(print(b))).toBe(printed);
  }

  test("empty map, pairs, spreads, postfix ?, and ?? round-trip", () => {
    roundTrip("{}");
    roundTrip('{"a" => 1, "b" => 2}');
    roundTrip('{...x, "a" => 1, ...y}');
    roundTrip("Some(1) ?");
    roundTrip("f(Some(1) ?)");
    roundTrip("(x |> f()) ?");
    roundTrip("f(x) ? + 1");
    roundTrip("x ?? 0");
    roundTrip("xs |> List.head() ?? 0");
    roundTrip("a ?? b ?? c");
    roundTrip("(a ?? b) ?? c");
  });

  test("annotated and patterned fn round-trip", () => {
    roundTrip("fn (p: Str * Int) -> Int = p.2");
    roundTrip("fn ((x, y)) = x + y");
    roundTrip("fn (a, (_, v)) = a + v");
  });

  test("a brace around one expression stays a block", () => {
    const ast = mustRead("{ 1 }");
    expect(headOf(ast)).toBe("do");
    expect(text(print(ast))).toContain("{");
    expect(text(print(mustRead("{}"))).trim()).toBe("{}");
  });

  test("question is postfix and tighter than every infix; ?? is binary right-assoc at 0", () => {
    const some = mustRead("Some(1) ?");
    expect(headOf(some)).toBe("?");
    if (some.tag === "list") {
      expect(some.elems).toHaveLength(2);
      expect(headOf(some.elems[1]!)).toBe("Some");
    }
    const sum = mustRead("f(x) ? + 1");
    expect(headOf(sum)).toBe("+");
    if (sum.tag === "list") expect(headOf(sum.elems[1]!)).toBe("?");
    const pipedQ = mustRead("(x |> f()) ?");
    expect(headOf(pipedQ)).toBe("?");
    if (pipedQ.tag === "list") expect(headOf(pipedQ.elems[1]!)).toBe("|>");
    const tight = mustRead("xs |> List.head() ?");
    expect(headOf(tight)).toBe("|>");
    if (tight.tag === "list") expect(headOf(tight.elems[2]!)).toBe("?");
    const piped = mustRead("xs |> List.head() ?? 0");
    expect(headOf(piped)).toBe("??");
    if (piped.tag === "list") expect(headOf(piped.elems[1]!)).toBe("|>");
    const chain = mustRead("a ?? b ?? c");
    expect(headOf(chain)).toBe("??");
    if (chain.tag === "list") expect(headOf(chain.elems[2]!)).toBe("??");
    const left = mustRead("(a ?? b) ?? c");
    expect(headOf(left)).toBe("??");
    if (left.tag === "list") expect(headOf(left.elems[1]!)).toBe("??");
  });

  test("question needs a space before and whitespace or a delimiter after", () => {
    for (const src of ["a?b", "a ?b", "a? b"]) {
      const ques = lex(Buffer.from(src));
      expect(ques.ok).toBe(false);
      if (!ques.ok) expect(ques.error.message).toContain("whitespace");
    }
    for (const src of ["Some(1) ?", "f(Some(1) ?)", "(Some(1) ?)"]) {
      expect(lex(Buffer.from(src)).ok).toBe(true);
    }
    const arrow = lex(Buffer.from('"a"=>1'));
    expect(arrow.ok).toBe(false);
    if (!arrow.ok) expect(arrow.error.message).toContain("whitespace");
  });

  test("old defaulting `? 0` no longer parses", () => {
    expect(read("x ? 0").ok).toBe(false);
  });

  test("a map entry needs a value", () => {
    const r = read('{"a" => }');
    expect(r.ok).toBe(false);
  });
});

describe("caml tuples", () => {
  test("product types, literals, and projection round-trip", () => {
    const forms = mustAll(`
let make() -> Int * Str * Bool =
  (1, "a", true)
let a = make().1
let b = make().2
`);
    expect(headOf(forms[0]!)).toBe("defn");
    const printed = text(printAll(forms));
    expect(printed).toContain("Int * Str * Bool");
    expect(printed).toContain('(1, "a", true)');
    expect(printed).toContain(".1");
    expect(mustAll(printed).every((f, i) => astEqual(f, forms[i]!))).toBe(true);
  });

  test("tuple patterns in match arms", () => {
    const forms = mustAll(`
let f(p: Int * Str) -> Int =
  match (p)
    | (n, _) -> n
`);
    expect(text(printAll(forms))).toContain("(n, _)");
  });
});

describe("missing if else", () => {
  test("a Unit arm may omit else", () => {
    const forms = mustAll(`
let poke(ready: Bool) -> Unit =
  if (ready) -> println("go")
`);
    const typed = typecheckForms(forms);
    expect(typed.diagnostics.filter((d) => d.code === "E_TYPE_MISMATCH")).toEqual([]);
  });

  test("a non-Unit arm without else is a type error", () => {
    const forms = mustAll(`
let f(ready: Bool) -> Int =
  if (ready) -> 1
`);
    const typed = typecheckForms(forms);
    expect(typed.diagnostics.some((d) => d.code === "E_TYPE_MISMATCH")).toBe(true);
  });
});
