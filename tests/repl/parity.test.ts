import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, canonicalOutput, requireMn, runEval, runInter, withTempDir } from "./helpers";

requireMn();

interface Case {
  name: string;
  imports?: string;
  decls: string;
  expr: string;
}

const cases: Case[] = [
  {
    name: "arithmetic and recursion",
    decls: `let a = 7\nlet b = 5\nlet twice(x: Int) -> Int = x * 2\nlet fact(n: Int) -> Int = if (n <= 1) -> 1 | n * fact(n - 1)\n`,
    expr: "twice(a) + b - fact(4) / 2",
  },
  {
    name: "strings and chars",
    imports: `import std/string as String\nimport std/char as Char\n`,
    decls: `let s = "ab"\n`,
    expr: `String.concat(String.concat(s, "cd"), show(Char.to-code('A')))`,
  },
  {
    name: "lists",
    imports: `import std/list as List\n`,
    decls: `let xs = [1, 2, 3, 4]\n`,
    expr: `List.map(fn (x: Int) -> Int = x * x, List.reverse(xs))`,
  },
  {
    name: "maps",
    imports: `import std/map as Map\n`,
    decls: `let m = { "b" => 2, "a" => 1 }\n`,
    expr: `Map.set("c", 3, m)`,
  },
  {
    name: "records, tuples and projections",
    decls: `record Point {\n  x: Int\n  y: Int\n}\nlet p = Point(3, 4)\nlet t = (2, 5)\n`,
    expr: `p.x + p.y + t.1 + t.2`,
  },
  {
    name: "variants and match",
    imports: `import std/list as List\n`,
    decls: `type Shape =\n  | Dot\n  | Rect(Int, Int)\nlet area(s: Shape) -> Int = match (s)\n  | Dot -> 0\n  | Rect(w, h) -> w * h\nlet shapes = [Dot, Rect(3, 4), Rect(2, 5)]\n`,
    expr: `List.sum(List.map(area, shapes))`,
  },
  {
    name: "guards and loops",
    decls: `let r = ref(0)\nlet bump(n: Int) -> Int = match (n)\n  | x when x > 2 -> x + 10\n  | x -> x\nloop (i = 1) if (i <= 4) -> {\n  set!(r, deref(r) + bump(i))\n  recur(i + 1)\n} | ()\n`,
    expr: `deref(r)`,
  },
  {
    name: "refs and while",
    decls: `let out = ref("")\nlet i = ref(0)\nwhile (deref(i) < 3) {\n  set!(out, String.concat(deref(out), show(deref(i))))\n  set!(i, deref(i) + 1)\n}\n`,
    imports: `import std/string as String\n`,
    expr: `deref(out)`,
  },
  {
    name: "defer side effects",
    imports: `import std/string as String\n`,
    decls: `let log = ref("")\nlet f() -> Unit {\n  defer set!(log, String.concat(deref(log), "a"))\n}\nlet g() -> Unit {\n  defer set!(log, String.concat(deref(log), "b"))\n}\nlet run() -> Str {\n  f()\n  g()\n  deref(log)\n}\n`,
    expr: `run()`,
  },
  {
    name: "maybe and coalesce",
    decls: `let keep(x: Maybe Int) -> Maybe Int = {\n  let y = x ?\n  Some(y + 1)\n}\n`,
    expr: `[keep(Some(4)) ?? 0, keep(None) ?? 9, None ?? 7]`,
  },
  {
    name: "question early return",
    decls: `let pick(x: Maybe Int) -> Maybe Int = {\n  let n = x ?\n  Some(n + 1)\n}\n`,
    expr: `[pick(Some(4)), pick(None)]`,
  },
  {
    name: "floats and nan order",
    imports: `import std/float as Float\n`,
    decls: `let xs = (1.5, -0.5, 2.0)\nlet nan = f/(0.0, 0.0)\n`,
    expr: `[Float.is-nan(nan), Float.is-nan(xs.1), Float.f>(xs.1, xs.2)]`,
  },
];

describe("mn eval parity with mn inter", () => {
  test("mn eval matches mn inter across the evaluation corpus", () => {
    withTempDir((t) => {
      for (const c of cases) {
        const src = `${c.imports ?? ""}${c.decls}\nlet main() -> Unit = println(show(${c.expr}))\n`;
        const file = t.write(`${c.name.replace(/[^a-z0-9]+/gi, "-")}.mnd`, src);

        const inter = runInter(file);
        expect({ case: c.name, status: inter.status, stderr: inter.stderr }).toEqual({
          case: c.name,
          status: 0,
          stderr: "",
        });
        const evalResult = runEval(file, c.expr);
        expect({ case: c.name, status: evalResult.status, stderr: evalResult.stderr }).toEqual({
          case: c.name,
          status: 0,
          stderr: "",
        });
        expect({ case: c.name, out: canonicalOutput(evalResult.stdout) }).toEqual({
          case: c.name,
          out: canonicalOutput(inter.stdout),
        });
      }
    });
  });

  test("unsupported categories are documented and report E_REPL_UNSUPPORTED", () => {
    const evalSource = readFileSync(join(ROOT, "src/repl/eval.mnd"), "utf8");
    const match = evalSource.match(/pub let unsupported-categories\(\) -> List Str =\s*\[([^\]]+)\]/);
    expect(match).not.toBeNull();
    const categories = [...match![1]!.matchAll(/"([^"]+)"/g)].map((m) => m[1]!);
    expect(categories).toEqual([
      "filesystem/io",
      "process",
      "network/tls",
      "concurrency",
      "ffi/extern",
      "system/env/exit",
    ]);
    const docs = readFileSync(join(ROOT, "docs/tooling.md"), "utf8");
    for (const c of categories) expect(docs).toContain(`\`${c}\``);

    withTempDir((t) => {
      const file = t.write("io.mnd", `import std/io as Io\n\nlet main() -> Unit = ()\n`);
      const r = runEval(file, `Io.read-file("nope")`);
      expect(r.status).toBe(1);
      expect(r.stdout).toBe("");
      expect(r.stderr).toContain("error[E_REPL_UNSUPPORTED]");
      expect(r.stderr).toMatch(/:\d+:\d+: error\[E_REPL_UNSUPPORTED\]/);
    });
  });
});
