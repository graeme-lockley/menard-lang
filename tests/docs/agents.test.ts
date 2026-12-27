import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  checkLinks,
  expectCompiles,
  expectMainOutput,
  fences,
  markdownLinks,
  runMain,
  section,
} from "./harness.ts";

const root = join(import.meta.dir, "..", "..");
const agentsPath = join(root, "AGENTS.md");
const agents = readFileSync(agentsPath, "utf8");
const spec = readFileSync(join(root, "docs/menard-spec.md"), "utf8");

type Diagnostic = {
  code: string;
  severity: string;
  message: string;
  help?: string;
};

function checkJson(source: string): {
  status: number | null;
  diagnostics: Diagnostic[];
} {
  const dir = mkdtempSync(join(tmpdir(), "menard-agents-"));
  const file = join(dir, "snippet.mnd");
  try {
    writeFileSync(file, source);
    const r = spawnSync(
      process.execPath,
      ["run", "host/src/cli/menard.ts", "check", "--json", file],
      { cwd: root, encoding: "utf8", timeout: 30_000 },
    );
    let diagnostics: Diagnostic[] = [];
    try {
      diagnostics = JSON.parse(r.stdout ?? "{}").diagnostics ?? [];
    } catch {
      diagnostics = [];
    }
    return { status: r.status, diagnostics };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("AGENTS.md commands, sync and links", () => {
  test("AGENTS.md lists every required command", () => {
    const build = section(agents, "## Build and test");
    const commands = [...build.matchAll(/^\|\s*`([^`]+)`\s*\|/gm)].map(
      (m) => m[1]!,
    );
    for (const command of [
      "make",
      "make test",
      "make check-fixed-point",
      "make memory-checks",
      "make native-test",
      "mn test",
      "mn fmt --check",
      "make docs-check",
      "mn doc --check",
    ]) {
      expect(commands).toContain(command);
    }

    const mnSource = readFileSync(join(root, "src/mn.mnd"), "utf8");
    const knownMode = mnSource.match(
      /let known-mode\(s: Str\) -> Bool =([\s\S]*?)\n\n/,
    );
    expect(knownMode).not.toBeNull();
    const help = spawnSync(
      process.execPath,
      ["run", "host/src/cli/menard.ts", "--help"],
      { cwd: root, encoding: "utf8", timeout: 30_000 },
    );
    const hasDocMode =
      /\bdoc\b/.test(knownMode![1]!) ||
      /^\s+doc\b/m.test(help.stdout ?? "");
    const docRow = build
      .split("\n")
      .find((line) => line.includes("`mn doc --check`"))!;
    expect(docRow).toBeDefined();
    if (!hasDocMode) {
      expect(docRow).toMatch(/Pending TOOL-05/);
      expect(docRow).toContain("6c309bcb");
      expect(docRow).toContain("not in `mn --help` today");
    } else {
      expect(docRow).not.toMatch(/Pending TOOL-05/);
    }
  });

  test("AGENTS.md states the top traps", () => {
    const traps = section(agents, "## Top traps").replace(/\s+/g, " ");
    for (const token of [
      "Operators need spaces",
      "1 + 2",
      "1+2",
      "`;` is a comment",
      "Nullary constructors are values",
      "E_TYPE_NULLARY_CALL",
      "`?` propagates and `??` defaults",
      "E_TYPE_QUESTION_RETURN",
      "discards",
      "No currying",
      "Projections may need annotations",
      "`while` exists",
      "`defer` is LIFO and does not run on `panic`/`exit`",
      "`Int.from-str` is the only integer parser",
      "removed `Int` `parse`",
      "Float is orderable",
      "constructor-call",
      "Some(1)",
      "Point(1, 2)",
      "Network (`std/net`, TLS, `std/http`) is native-only",
      "Err(Net.Unsupported)",
    ]) {
      expect(traps).toContain(token);
    }
  });

  test("AGENTS.md states the source and project model", () => {
    const model = section(agents, "## Source and project model").replace(
      /\s+/g,
      " ",
    );
    expect(model).toContain("Menard source");
    expect(model).toContain("project.mnd");
    expect(model).toContain("deps.mnd");
    expect(model).toContain("TOOL-09");
    expect(model).toContain("no TOML, JSON, or YAML manifest");
    expect(model).toContain("no TypeScript REPL");
    expect(model).toContain("TOOL-13");
    expect(model).toContain("`mn eval`");
  });

  test("repo map and checklist names resolve", () => {
    for (const heading of ["## Repo map", "## Changing the language"]) {
      const body = section(agents, heading);
      const tokens = [...body.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);
      const paths = tokens.filter(
        (t) =>
          /^\.?[\w-]+\//.test(t) ||
          /^(?:Makefile|VERSION)$/.test(t) ||
          /\.(?:md|mnd|ts)$/.test(t),
      );
      expect(paths.length).toBeGreaterThan(0);
      for (const path of paths) {
        expect(existsSync(join(root, path))).toBe(true);
      }
    }
  });

  test("README links both at the top and CONTRIBUTING references the checklist", () => {
    const readmePath = join(root, "README.md");
    const contributingPath = join(root, "CONTRIBUTING.md");
    const readme = readFileSync(readmePath, "utf8");
    const contributing = readFileSync(contributingPath, "utf8");

    const opening = readme.slice(0, readme.indexOf("```"));
    const openingLinks = markdownLinks(opening).map(
      (raw) => raw.split(/\s+/)[0]!,
    );
    expect(openingLinks).toContain("docs/reference.md");
    expect(openingLinks).toContain("AGENTS.md");

    expect(contributing).toContain("Changing the language checklist");
    expect(contributing).toContain(
      "[AGENTS.md#changing-the-language](AGENTS.md#changing-the-language)",
    );

    checkLinks(readmePath, readme);
    checkLinks(agentsPath, agents);
    checkLinks(contributingPath, contributing);
  });
});

describe("trap sentinels", () => {
  test("sentinel: operators need spaces", () => {
    const bad = checkJson("let main() -> Int = 1+2\n");
    expect(bad.status).not.toBe(0);
    expect(bad.diagnostics.length).toBeGreaterThan(0);

    const glued = checkJson("let main() -> Int = n+1\n");
    const d = glued.diagnostics.find((x) => x.code === "E_TYPE_UNBOUND");
    expect(d).toBeDefined();
    expect(d!.help ?? "").toMatch(/operators need a space/i);

    expectCompiles("let main() -> Int = 1 + 2\n");
  });

  test("sentinel: nullary constructors are values", () => {
    expectCompiles("let f() -> Maybe Int = None\n");
    const bad = checkJson("let f() -> Maybe Int = None()\n");
    expect(bad.status).not.toBe(0);
    const d = bad.diagnostics.find((x) => x.code === "E_TYPE_NULLARY_CALL");
    expect(d).toBeDefined();
    expect(d!.message).toContain("None");
    expect(d!.help ?? "").toMatch(/remove the parentheses/i);
  });

  test("sentinel: ? propagates and ?? defaults", () => {
    const propagate = `let f(x: Maybe Int) -> Maybe Int {
  let n = x ?
  Some(n + 1)
}

let main() -> Int {
  println(f(Some(2)) ?? 0)
  println(f(None) ?? 9)
  0
}
`;
    expectCompiles(propagate);
    expectMainOutput(propagate, "3\n9\n");

    const wrongReturn = checkJson("let f() -> Int =\n  Some(1) ?\n");
    expect(wrongReturn.status).not.toBe(0);
    const d = wrongReturn.diagnostics.find(
      (x) => x.code === "E_TYPE_QUESTION_RETURN",
    );
    expect(d).toBeDefined();
    expect(d!.help ?? "").toMatch(/return type|returns Int/i);

    const fallback = `import std/int as Int

let main() -> Int {
  let r = Err("boom")
  println(Int.from-str("x") ?? 7)
  println(r ?? 7)
  0
}
`;
    expectCompiles(fallback);
    expectMainOutput(fallback, "7\n7\n");
  });

  test("sentinel: while exists", () => {
    const src = `let main() -> Int {
  let r = ref(0)
  while (deref(r) < 3) {
    set!(r, deref(r) + 1)
  }
  println(deref(r))
  0
}
`;
    expectCompiles(src);
    expectMainOutput(src, "3\n");

    const specSection = section(spec, "### 2.5 ");
    const core = fences(specSection).find(
      (f) => f.body.includes("defn") && f.body.includes("defrec"),
    );
    expect(core).toBeDefined();
    const liveHeads = core!.body.split(/\s+/).filter(Boolean);
    expect(liveHeads).toContain("while");
    expect(liveHeads).toContain("defer");
  });

  test("sentinel: defer is LIFO and not on panic/exit", () => {
    const order = `let main() -> Int {
  defer println("outer")
  {
    defer println("inner")
    println("body")
  }
  0
}
`;
    expectCompiles(order);
    expectMainOutput(order, "body\ninner\nouter\n");

    const panics = `let main() -> Int {
  defer println("cleanup-must-not-run")
  panic("boom")
}
`;
    expectCompiles(panics);
    const r = runMain(panics);
    expect(r.status).not.toBe(0);
    expect(r.stdout).toBe("");
    expect(r.stderr).toContain("boom");

    const specSection = section(spec, "### 2.5 ").replace(/\s+/g, " ");
    expect(specSection).toContain("`defer`");
    expect(specSection).toContain("Not on `panic` or `exit`");
  });

  test(`sentinel: Int.from-str not ${["Int", "parse"].join(".")}`, () => {
    const intSrc = readFileSync(join(root, "stdlib/int.mnd"), "utf8");
    expect(intSrc).toMatch(/^pub\s+let\s+from-str\b/m);
    expect(intSrc).toMatch(
      /pub\s+let\s+from-str\([^)]*\)\s*->\s*Maybe\s+Int\b/,
    );
    expect(intSrc).not.toMatch(/^pub\s+let\s+parse\b/m);
    expect(intSrc).not.toContain(["Int", "parse"].join("."));

    const src = `import std/int as Int

let main() -> Int {
  println(Int.from-str("12") ?? 0)
  println(Int.from-str("nope") ?? 0)
  0
}
`;
    expectCompiles(src);
    expectMainOutput(src, "12\n0\n");
  });

  test("sentinel: Float orderable and constructor-call show", () => {
    const src = `import std/list as List

record Point {
  x: Int
  y: Int
}

let main() -> Int {
  println(show(Some(1)))
  println(show(Point(1, 2)))
  println([3.0, -1.5, 2.0] |> List.sort())
  println(f<(-inf, -1.0))
  0
}
`;
    expectCompiles(src);
    expectMainOutput(
      src,
      "Some(1)\nPoint(1, 2)\n[-1.5, 2.0, 3.0]\ntrue\n",
    );
    const decisions = readFileSync(join(root, "docs/decisions.md"), "utf8");
    expect(decisions).toContain("LANG-01");
    expect(decisions).toContain("LANG-03");
    expect(spec).toContain("Some(1)");
    expect(spec).toContain("-inf < finite < +inf < nan");
  });

  test("sentinel: projections may need annotations", () => {
    const annotated = `import std/list as List

let main() -> Int {
  println(List.map(fn (p: Str * Int) -> Int = p.2, [("a", 3)]))
  0
}
`;
    expectCompiles(annotated);
    expectMainOutput(annotated, "[3]\n");

    const unannotated = `import std/list as List

let main() -> Int {
  println(List.map(fn (p) = p.1, [(1, 2)]))
  0
}
`;
    const result = checkJson(unannotated);
    if (result.status !== 0) {
      expect(
        result.diagnostics.some((x) => x.code === "E_TYPE_MISMATCH"),
      ).toBe(true);
      expect(agents).toContain("Projections may need annotations");
    } else {
      expect(agents).not.toContain("Projections may need annotations");
    }
  });

  test("sentinel: network is native-only", () => {
    const traps = section(agents, "## Top traps");
    expect(traps).toContain(
      "Network (`std/net`, TLS, `std/http`) is native-only",
    );
    expect(traps).toContain("Err(Net.Unsupported)");

    const guide = readFileSync(join(root, "docs/guide.md"), "utf8");
    const net = section(guide, "## Network is native-only");
    expect(net).toContain("native-only");
    expect(net).toContain("`std/net`");
    expect(net).toContain("`std/http`");
    expect(net).toContain("`mn inter`");

    const fixture = join(root, "tests/net/inter-boundary.mnd");
    expect(existsSync(fixture)).toBe(true);
    expect(readFileSync(fixture, "utf8")).toContain("Net.Unsupported");
  });
});
