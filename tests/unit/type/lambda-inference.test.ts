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
