import { describe, expect, test } from "bun:test";
import { desugarAll } from "../../../host/src/desugar/index.ts";
import { readAll, print, symName } from "../../../host/src/reader/index.ts";

function desugarSrc(src: string) {
  const r = readAll(src);
  if (!r.ok) throw new Error(r.error.message);
  return desugarAll(r.forms);
}

function desugared(src: string): string {
  const r = desugarSrc(src);
  expect(r.ok).toBe(true);
  if (!r.ok) return "";
  return Buffer.from(print(r.forms[0]!)).toString("latin1");
}

describe("desugar", () => {
  test("and and or desugar to if", () => {
    expect(desugared("true && false")).toContain("if");
    expect(desugared("true || false")).toContain("if");
  });

  test("arithmetic and comparisons expand to binary calls", () => {
    expect(desugared("1 + 2")).toBe("1 + 2");
    expect(desugared("1 + 2 + 3 + 4")).toBe("1 + 2 + 3 + 4");
    expect(desugared("2 * 3 * 4")).toBe("2 * 3 * 4");
    expect(desugared('concat("a", "b", "c")')).toBe('concat("a", "b", "c")');
    expect(desugared('concat("a")')).toBe('concat("a")');
    expect(desugared("10 - 3 - 2")).toBe("10 - 3 - 2");
    expect(desugared("-(4)")).toBe("0 - 4");
    expect(desugared("8 / 4 / 2")).toBe("8 / 4 / 2");
    expect(desugared("f+(1.0, 2.0, 3.0)")).toBe("f+(f+(1.0, 2.0), 3.0)");
    expect(desugared("f-(1.5)")).toBe("f-(0.0, 1.5)");
    expect(desugared("1 < 2 < 3")).toBe("if (1 < 2) -> 2 < 3 | false");
    // Nested if stays `if` (printer never rewrites to `cond` — TOOL-01 AC4).
    expect(desugared("1 < 2 < 3 < 4")).toBe(
      "if (1 < 2) ->\n  if (2 < 3) -> 3 < 4 | false | false",
    );
    expect(desugared("1 == 2 == 3")).toBe("if (1 == 2) -> 2 == 3 | false");
  });

  test("cond from the reader desugars like an if chain", () => {
    const cond = desugared(`let sign(n: Int) -> Str =
  cond
    | n < 0 -> "negative"
    | n == 0 -> "zero"
    | else -> "positive"`);
    const ifChain = desugared(`let sign(n: Int) -> Str =
  if (n < 0) -> "negative" | if (n == 0) -> "zero" | "positive"`);
    expect(cond).toBe(ifChain);
    expect(cond).toContain("if (n < 0)");
    expect(cond).not.toContain("cond");
  });

  test("a bracket list desugars to Cons/Nil, including inside match", () => {
    const s = desugared(`match (xs)
  | [] -> 0
  | [h, t] -> h + t
  | _ -> f([1, 2])`);
    expect(s).toBe(
      `match (xs)
  | Nil -> 0
  | h :: t :: Nil -> h + t
  | _ -> f(1 :: 2 :: Nil)`,
    );
  });

  test("a type-parameter bracket is not a list literal", () => {
    expect(desugared("let id[a](x: a) -> a =\n  x")).toBe("let id[a](x: a) -> a =\n  x");
  });

  test("a local type-parameter bracket is not a list literal", () => {
    const src = `let main() -> Int {
  let id[a](x: a) -> a = x
  id(1)
}
`;
    expect(desugared(src)).toBe(`let main() -> Int {
  let id[a](x: a) -> a =
    x
  id(1)
}`);
  });

  test("pub let keeps its type-parameter bracket", () => {
    expect(desugared("pub let id[a](x: a) -> a =\n  x")).toBe("pub let id[a](x: a) -> a =\n  x");
  });

  test("|> appends the left value as the last argument", () => {
    // Projected callees print as `List.filter(...)`, not `(List.filter)(...)`.
    expect(
      desugared("tokens |> List.filter-map(I.from-str) |> List.filter(fn (n) = n <= 1000)"),
    ).toBe("List.filter(fn (n) = n <= 1000, List.filter-map(I.from-str, tokens))");
    expect(desugared("input |> String.drop(idx + 1) |> String.split-using(separators)")).toBe(
      "String.split-using(separators, String.drop(idx + 1, input))",
    );
    expect(desugared("numbers |> List.filter(is-negative) |> Err()")).toBe(
      "Err(List.filter(is-negative, numbers))",
    );
    expect(desugared("numbers |> List.fold(fn (a, n) = a + n, 0)")).toBe(
      "List.fold(fn (a, n) = a + n, 0, numbers)",
    );
    expect(desugared("s |> String.drop(n)")).toBe("String.drop(n, s)");
    expect(desugared("s |> String.index-of-from(sep, i)")).toBe("String.index-of-from(sep, i, s)");
  });

  test("a map literal becomes map-set and a spread mentions map-keys once", () => {
    expect(desugared('{"a" => 1, "b" => 2}')).toBe('map-set(map-set(map-new(), "a", 1), "b", 2)');
    const spread = desugared("{...x, \"a\" => 1}");
    expect(spread.split("map-keys").length - 1).toBe(1);
    expect(spread).toContain("map-set");
  });

  test("question stays a postfix core form and requires one operand", () => {
    expect(desugared("Some(1) ?")).toBe("Some(1) ?");
    expect(desugared("g(x) ?")).toBe("g(x) ?");
    const span = { start: 0, end: 1 };
    const bad = desugarAll([
      {
        tag: "list",
        kind: "paren",
        elems: [
          { tag: "sym", name: symName("?"), span },
          { tag: "int", value: 1n, span },
          { tag: "int", value: 2n, span },
        ],
        span,
      },
    ]);
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.diagnostics[0]?.code).toBe("E_DESUGAR_ARITY");
      expect(bad.diagnostics[0]?.message).toBe("? expects a Maybe or Result");
    }
  });

  test("coalesce stays a core form and requires two operands", () => {
    const text = desugared('Some(1) ?? panic("no")');
    expect(text).toContain('Some(1) ?? panic("no")');
    const span = { start: 0, end: 1 };
    const bad = desugarAll([
      {
        tag: "list",
        kind: "paren",
        elems: [
          { tag: "sym", name: symName("??"), span },
          { tag: "int", value: 1n, span },
        ],
        span,
      },
    ]);
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.diagnostics[0]?.code).toBe("E_DESUGAR_ARITY");
      expect(bad.diagnostics[0]?.message).toBe("?? expects a Maybe or Result and a default");
    }
  });

  test("a bare name is not a pipe target", () => {
    const r = desugarSrc("xs |> List.map");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.diagnostics[0]?.code).toBe("E_DESUGAR_PIPE");
      expect(r.diagnostics[0]?.message).toBe("pipe expects a call");
    }
  });
});
