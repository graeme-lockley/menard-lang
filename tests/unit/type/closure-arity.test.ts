import { describe, expect, test } from "bun:test";
import { diagnose, run } from "../../../host/src/interp/pipeline.ts";
import { createHost, createVirtualFs, createLiveHost } from "../../../host/src/host/index.ts";

const CODE = "E_TYPE_CLOSURE_ARITY";
const MESSAGE = "closure application supports at most 8 arguments";
const HELP =
  "use at most 8 closure parameters or arguments, or call a named top-level function directly";

const REPRO = `let main() -> Int {
  let f = fn (a: Int, b: Int, c: Int, d: Int, e: Int, g: Int, h: Int, i: Int, j: Int) -> Int = a + j
  f(1, 2, 3, 4, 5, 6, 7, 8, 9)
}
`;

function closureDiags(src: string) {
  return diagnose(src).filter((d) => d.code === CODE);
}

describe("E_TYPE_CLOSURE_ARITY", () => {
  test("reproduction reports the ninth parameter and ninth argument", () => {
    const diags = diagnose(REPRO);
    const closure = diags.filter((d) => d.code === CODE);
    expect(closure).toHaveLength(2);
    expect(diags.some((d) => d.code === "E_TYPE_ARITY")).toBe(false);

    const paramStart = REPRO.indexOf("j: Int");
    const argStart = REPRO.indexOf("9)");
    expect(paramStart).toBeGreaterThan(-1);
    expect(argStart).toBeGreaterThan(paramStart);

    for (const d of closure) {
      expect(d.severity).toBe("error");
      expect(d.category).toBe("type");
      expect(d.message).toBe(MESSAGE);
      expect(d.help).toBe(HELP);
    }
    expect(closure[0]!.span).toEqual({
      start: paramStart,
      end: paramStart + "j: Int".length,
    });
    expect(closure[1]!.span).toEqual({ start: argStart, end: argStart + 1 });
  });

  test("run rejects the reproduction through diagnose", () => {
    const r = run(REPRO);
    expect(r.ok).toBe(false);
    if (!r.ok && r.kind === "diagnostics") {
      expect(r.diagnostics.filter((d) => d.code === CODE)).toHaveLength(2);
      expect(r.diagnostics.every((d) => d.code !== "E_TYPE_ARITY")).toBe(true);
    } else {
      throw new Error(`expected diagnostics, got ${JSON.stringify(r)}`);
    }
  });

  test("a nine-parameter anonymous fn is rejected at the ninth parameter", () => {
    const src = `let main() -> Int {
  let f = fn (a, b, c, d, e, f2, g, h, i) = a + i
  f(1, 2, 3, 4, 5, 6, 7, 8, 9)
}
`;
    const ds = closureDiags(src);
    expect(ds).toHaveLength(2);
    expect(ds[0]!.span.start).toBe(src.indexOf("i)"));
    expect(ds[0]!.span.end).toBe(src.indexOf("i)") + 1);
    expect(ds[1]!.span.start).toBe(src.lastIndexOf("9)"));
  });

  test("a named local function with nine parameters is rejected", () => {
    const src = `let main() -> Int {
  let g(a: Int, b: Int, c: Int, d: Int, e: Int, f: Int, h: Int, i: Int, j: Int) -> Int = a
  g(1, 2, 3, 4, 5, 6, 7, 8, 9)
}
`;
    const ds = closureDiags(src);
    expect(ds).toHaveLength(2);
    expect(ds[0]!.span.start).toBe(src.indexOf("j: Int"));
    expect(ds[1]!.span.start).toBe(src.lastIndexOf("9)"));
  });

  test("an explicit-parameter local function with nine parameters is rejected", () => {
    const src = `let main() -> Int {
  let f[a](x: a, y: a, z: a, q: a, r: a, s: a, t: a, u: a, v: a) -> a = x
  f(1, 2, 3, 4, 5, 6, 7, 8, 9)
}
`;
    const ds = closureDiags(src);
    expect(ds).toHaveLength(2);
    expect(ds[0]!.span.start).toBe(src.indexOf("v: a"));
    expect(ds[1]!.span.start).toBe(src.lastIndexOf("9)"));
  });

  test("a closure called with nine arguments reports only closure arity for the call", () => {
    const src = `let main() -> Int {
  let f = fn (a, b, c, d, e, f2, g, h) = a + h
  f(1, 2, 3, 4, 5, 6, 7, 8, 9)
}
`;
    const diags = diagnose(src);
    const ds = diags.filter((d) => d.code === CODE);
    expect(ds).toHaveLength(1);
    expect(ds[0]!.message).toBe(MESSAGE);
    expect(ds[0]!.help).toBe(HELP);
    expect(ds[0]!.span).toEqual({ start: src.lastIndexOf("9)"), end: src.lastIndexOf("9)") + 1 });
    expect(diags.some((d) => d.code === "E_TYPE_ARITY")).toBe(false);
  });

  test("a local alias of a closure is still an indirect call", () => {
    const src = `let main() -> Int {
  let f = fn (a) = a
  let g = f
  g(1, 2, 3, 4, 5, 6, 7, 8, 9)
}
`;
    const ds = closureDiags(src);
    expect(ds).toHaveLength(1);
    expect(ds[0]!.span.start).toBe(src.lastIndexOf("9)"));
  });

  test("a closure stored in a record field and applied through a projection is rejected", () => {
    const src = `pub record Box {
  f: (Int, Int, Int, Int, Int, Int, Int, Int) -> Int
}

let main() -> Int {
  let b = Box(fn (a, b, c, d, e, f2, g, h) = a)
  b.f(1, 2, 3, 4, 5, 6, 7, 8, 9)
}
`;
    const ds = closureDiags(src);
    expect(ds).toHaveLength(1);
    expect(ds[0]!.span.start).toBe(src.lastIndexOf("9)"));
  });

  test("exactly eight parameters and eight arguments stay valid", () => {
    const src = `let main() -> Int {
  let n = 1
  let f = fn (a, b, c, d, e, f2, g, h) = a + h + n
  f(1, 2, 3, 4, 5, 6, 7, 8)
}
`;
    expect(diagnose(src)).toEqual([]);
  });

  test("a record field closure at exactly eight arguments stays valid", () => {
    const src = `pub record Box {
  f: (Int, Int, Int, Int, Int, Int, Int, Int) -> Int
}

let main() -> Int {
  let b = Box(fn (a, b, c, d, e, f2, g, h) = a)
  b.f(1, 2, 3, 4, 5, 6, 7, 8)
}
`;
    expect(diagnose(src)).toEqual([]);
  });

  test("a direct top-level defn takes and receives more than eight arguments", () => {
    const src = `let big(a: Int, b: Int, c: Int, d: Int, e: Int, f: Int, g: Int, h: Int, i: Int) -> Int =
  a + b + c + d + e + f + g + h + i

let main() -> Int =
  big(1, 2, 3, 4, 5, 6, 7, 8, 9)
`;
    expect(diagnose(src)).toEqual([]);
  });

  test("constructor applications with more than eight payloads are exempt", () => {
    const src = `type Big =
  | Big(Int, Int, Int, Int, Int, Int, Int, Int, Int)

let main() -> Int {
  let b = Big(1, 2, 3, 4, 5, 6, 7, 8, 9)
  0
}
`;
    expect(diagnose(src)).toEqual([]);
  });

  test("print and println variadics keep their existing handling", () => {
    const src = `let main() -> Int {
  print(1, 2, 3, 4, 5, 6, 7, 8, 9)
  println(1, 2, 3, 4, 5, 6, 7, 8, 9)
  0
}
`;
    expect(diagnose(src)).toEqual([]);
  });

  test("imported closures are rejected through module aliases and re-exports", () => {
    const files = {
      "/lib.mnd": `pub let big(a: Int, b: Int, c: Int, d: Int, e: Int, f: Int, g: Int, h: Int, i: Int) -> Int =
  a + b + c + d + e + f + g + h + i
pub let closure = fn (a: Int) -> Int = a
`,
      "/wrap.mnd": `pub import "./lib.mnd"\n`,
      "/direct.mnd": `import "./lib.mnd" as Lib
let main() -> Int =
  Lib.big(1, 2, 3, 4, 5, 6, 7, 8, 9)
`,
      "/qualified.mnd": `import "./lib.mnd" as Lib
let main() -> Int =
  Lib.closure(1, 2, 3, 4, 5, 6, 7, 8, 9)
`,
      "/reexport.mnd": `import "./wrap.mnd" as Wrap
let main() -> Int =
  Wrap.closure(1, 2, 3, 4, 5, 6, 7, 8, 9)
`,
    };
    const host = createHost({ fs: createVirtualFs(files) });
    const direct = host.readFile("/direct.mnd");
    expect(direct.ok).toBe(true);
    if (direct.ok) {
      expect(diagnose(direct.bytes, { path: "/direct.mnd", host })).toEqual([]);
    }
    for (const path of ["/qualified.mnd", "/reexport.mnd"]) {
      const f = host.readFile(path);
      expect(f.ok).toBe(true);
      if (!f.ok) continue;
      const ds = diagnose(f.bytes, { path, host }).filter((d) => d.code === CODE);
      expect(ds).toHaveLength(1);
      expect(ds[0]!.message).toBe(MESSAGE);
      expect(ds[0]!.help).toBe(HELP);
    }
  });

  test("a nine-parameter lambda passed for an expected function type reports once", () => {
    const src = `let apply(g: (Int, Int, Int, Int, Int, Int, Int, Int, Int) -> Int) -> Int =
  g(1, 2, 3, 4, 5, 6, 7, 8, 9)
let main() -> Int =
  apply(fn (a, b, c, d, e, f2, g, h, i) = a)
`;
    const diags = diagnose(src);
    const ds = diags.filter((d) => d.code === CODE);
    expect(ds).toHaveLength(2);
    expect(diags.some((d) => d.code === "E_TYPE_ARITY")).toBe(false);
    const callArg = src.indexOf("9)\nlet main");
    const ninthParam = src.indexOf("i)");
    expect(ds[0]!.span).toEqual({ start: callArg, end: callArg + 1 });
    expect(ds[1]!.span).toEqual({ start: ninthParam, end: ninthParam + 1 });
  });

  test("an inline nine-parameter lambda head reports the parameter before the argument", () => {
    const src = `let main() -> Int =
  (fn (a, b, c, d, e, f2, g, h, i) = a)(1, 2, 3, 4, 5, 6, 7, 8, 9)
`;
    const diags = diagnose(src);
    const ds = diags.filter((d) => d.code === CODE);
    expect(ds).toHaveLength(2);
    expect(diags.some((d) => d.code === "E_TYPE_ARITY")).toBe(false);
    const ninthParam = src.indexOf("i)");
    const ninthArg = src.lastIndexOf("9)");
    expect(ds[0]!.span).toEqual({ start: ninthParam, end: ninthParam + 1 });
    expect(ds[1]!.span).toEqual({ start: ninthArg, end: ninthArg + 1 });
  });

  test("a closure arity call still infers arguments for downstream errors", () => {
    const src = `let main() -> Int {
  let f = fn (a: Str, b: Int, c: Int, d: Int, e: Int, g: Int, h: Int, i: Int, j: Int) -> Int = a
  f(1, 2, 3, 4, 5, 6, 7, 8, 9)
}
`;
    const diags = diagnose(src);
    expect(diags.some((d) => d.code === CODE)).toBe(true);
    expect(diags.some((d) => d.code === "E_TYPE_ARITY")).toBe(false);
    expect(diags.some((d) => d.code === "E_TYPE_MISMATCH")).toBe(true);
  });

  test("run evaluates an exactly-eight closure normally", () => {
    const host = createLiveHost({ realFs: true, argv: [] });
    const src = `let main() -> Int {
  let f = fn (a, b, c, d, e, f2, g, h) = a + b + c + d + e + f2 + g + h
  f(5, 5, 5, 5, 5, 5, 5, 5)
}
`;
    const r = run(src, { host });
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(40n);
    else throw new Error(`expected an Int value, got ${JSON.stringify(r)}`);
  });
});
