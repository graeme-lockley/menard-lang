import { describe, expect, test } from "bun:test";
import { diagnose } from "../../../host/src/interp/pipeline.ts";
import { createHost, createVirtualFs } from "../../../host/src/host/index.ts";

function diags(source: string) {
  const host = createHost({ fs: createVirtualFs({ "/main.mnd": source }) });
  return diagnose(source, { path: "/main.mnd", host });
}

const PRELUDE = `import std/list as List

pub record Address {
  city: Str
}

pub record U {
  name: Str,
  address: Address
}
`;

describe("LANG-05 lambda expected-type inference", () => {
  test("piped and direct map infer record field projections", () => {
    const src = `${PRELUDE}
let piped(xs: List U) -> List Str =
  xs |> List.map(fn (u) = u.name)

let direct(xs: List U) -> List Str =
  List.map(fn (u) = u.name, xs)
`;
    expect(diags(src)).toEqual([]);
  });

  test("filter and sort-by infer product projections", () => {
    const src = `${PRELUDE}
let positives(xs: List (Int * Int)) -> List (Int * Int) =
  xs |> List.filter(fn (p) = p.1 > 0)

let sorted(xs: List (Int * Int)) -> List (Int * Int) =
  xs |> List.sort-by(fn (p) = -p.2)
`;
    expect(diags(src)).toEqual([]);
  });

  test("nested projections and tuple construction infer inside lambdas", () => {
    const src = `${PRELUDE}
let cities(xs: List U) -> List Str =
  List.map(fn (u) = u.address.city, xs)

let pairs(xs: List (Int * Int)) -> List (Int * Int) =
  List.map(fn (p) = (p.1, p.2), xs)
`;
    expect(diags(src)).toEqual([]);
  });

  test("a lambda returned by a lambda inherits the outer expected return type", () => {
    const src = `${PRELUDE}
let make() -> (Int) -> (U) -> Str =
  fn (n) = fn (u) = u.name

let make-block() -> (U) -> Str {
  fn (u) = u.name
}
`;
    expect(diags(src)).toEqual([]);
  });

  test("if and match bodies can use projected lambda parameters", () => {
    const src = `${PRELUDE}
let labelled(xs: List U) -> List Str =
  List.map(
    fn (u) =
      if (u.address.city == "Paris") -> u.name | u.address.city,
    xs
  )

let summed(xs: List (Int * Int)) -> List Int =
  List.map(fn (p) = (match (p)
    | (a, b) -> a + b), xs)
`;
    expect(diags(src)).toEqual([]);
  });
});

describe("LANG-05 ambiguous lambda parameters", () => {
  test("record and tuple projection report E_TYPE_AMBIGUOUS_LAMBDA at the parameter", () => {
    for (const [src, name] of [
      ["let f = fn (u) = u.name\n", "u"],
      ["let f = fn (p) = p.1\n", "p"],
    ] as const) {
      const ds = diags(src);
      expect(ds.length).toBe(1);
      expect(ds[0]!.code).toBe("E_TYPE_AMBIGUOUS_LAMBDA");
      expect(ds[0]!.message).toBe(`lambda parameter ${name} has no known type`);
      expect(ds[0]!.help).toBe(
        `annotate parameter ${name} with its record or product type`,
      );
      expect(ds[0]!.span).toEqual({ start: 12, end: 13 });
    }
  });

  test("a chained ambiguous projection reports once and does not cascade", () => {
    const ds = diags("let f = fn (u) = u.address.city\n");
    expect(ds.map((d) => d.code)).toEqual(["E_TYPE_AMBIGUOUS_LAMBDA"]);
    expect(ds[0]!.message).toBe("lambda parameter u has no known type");
    expect(ds[0]!.span).toEqual({ start: 12, end: 13 });
  });

  test("an empty collection leaves the lambda parameter open", () => {
    const src = `${PRELUDE}
let xs = List.map(fn (u) = u.name, [])
`;
    const ds = diags(src);
    expect(ds.map((d) => d.code)).toEqual(["E_TYPE_AMBIGUOUS_LAMBDA"]);
    expect(ds[0]!.message).toBe("lambda parameter u has no known type");
  });

  test("annotated parameters and generic type parameters keep E_TYPE_MISMATCH", () => {
    const annotated = diags("let f = fn (u: Int) -> Str = u.name\n");
    expect(annotated.map((d) => d.code)).toEqual(["E_TYPE_MISMATCH"]);
    expect(annotated[0]!.message).toBe("expected a record, found Int");

    const generic = diags("let f[a](x: a) -> Str = x.name\n");
    expect(generic.map((d) => d.code)).toEqual(["E_TYPE_MISMATCH"]);
    expect(generic[0]!.message).toBe("expected a record, found a");
  });
});
