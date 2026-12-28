import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  checkLinks,
  expectCompiles,
  fences,
  headingSlugs,
  runMain,
  section,
  stripFences,
} from "./harness.ts";

const root = join(import.meta.dir, "..", "..");
const guidePath = join(root, "docs/guide.md");
const examplesReadmePath = join(root, "examples/README.md");
const guide = readFileSync(guidePath, "utf8");
const examplesReadme = readFileSync(examplesReadmePath, "utf8");
const stdlib = readFileSync(join(root, "docs/stdlib.md"), "utf8");

const moduleHeadings: Record<string, string> = {
  "std/basics": "Basics",
  "std/maybe": "Maybe",
  "std/result": "Result",
  "std/list": "List",
  "std/map": "Map",
  "std/set": "Set",
  "std/tuple": "Tuple",
  "std/string": "String",
  "std/char": "Char",
  "std/int": "Int",
  "std/float": "Float",
  "std/random": "Random",
  "std/string-buffer": "StringBuffer",
  "std/io": "Io",
  "std/fs": "Fs",
  "std/time": "Time",
  "std/path": "Path",
  "std/json": "Json",
  "std/proc": "Proc",
  "std/sys": "Sys",
  "std/task": "Task",
  "std/actor": "Actor",
  "std/supervisor": "Supervisor",
  "std/net": "Net",
  "std/http": "Http / Rest",
  "std/rest": "Http / Rest",
  "std/console": "Console",
  "std/cli": "Cli",
  "std/test": "Test",
  "std/sched": "Sched",
};

describe("guide snippets and truth", () => {
  test("the guide's Color declaration is positional and compiles", () => {
    const variants = section(guide, "### Variants");
    expect(variants).toContain("Rgb(Int, Int, Int)");
    expect(variants).not.toMatch(/Rgb\(\s*r\s*:/);
    expect(variants).toContain("positional");
    expect(variants).toContain("record");
    expect(variants).toContain("Rgb(1, 2, 3)");
    expect(variants).toContain("Rgb(r, g, b)");

    const color = fences(variants).find((f) => f.body.includes("type Color"));
    expect(color).toBeDefined();
    expect(color!.body).toContain("| Rgb(Int, Int, Int)");
    expectCompiles(color!.body);
  });

  test("the while paragraph links syntax.md", () => {
    const loop = section(guide, "### `loop` and `recur`");
    expect(loop).toContain("`while`");

    const syntax = readFileSync(join(root, "docs/syntax.md"), "utf8");
    const syntaxSlugs = headingSlugs(syntax);
    const syntaxLinks = [...loop.matchAll(/\[[^\]]*\]\((syntax\.md#[^)]+)\)/g)].map(
      (m) => m[1]!,
    );
    expect(syntaxLinks.length).toBeGreaterThan(0);
    expect(syntaxLinks).toContain("syntax.md#5-expressions");
    for (const target of syntaxLinks) {
      expect(syntaxSlugs).toContain(target.split("#")[1]!);
    }

    const specAnchors = [
      ...loop.matchAll(/\[[^\]]*\]\(menard-spec\.md#([^)]+)\)/g),
    ].map((m) => m[1]!);
    expect(specAnchors.length).toBeGreaterThanOrEqual(2);
  });

  test("guide contains no stale APIs or old show/float text", () => {
    // Built by concatenation so the repository-wide removed-parser scan does
    // not flag this assertion as a call site.
    expect(guide).not.toContain("Int" + "." + "parse");
    expect(guide).not.toMatch(/(^|[^?])\? 0\b/m);
    expect(guide).toContain("Int.from-str");
    expect(guide).toContain("?? 0");

    for (const block of fences(guide)) {
      expect(block.body).not.toMatch(/\b(?:None|Red)\(\)/);
    }
    const prose = stripFences(guide).replace(/not `Red\(\)`/g, "");
    expect(prose).not.toMatch(/\b(?:None|Red)\(\)/);

    for (const old of ["(Some ", "(Point ", "(Rgb "]) {
      expect(guide).not.toContain(old);
    }
    expect(guide).not.toContain("unorderable");

    expect(guide).toContain("Some(1)");
    expect(guide).toContain("Point(1, 2)");
    expect(guide).toContain('{"a" => 1}');
    expect(guide).toContain("-inf < finite < +inf < nan");
    expect(guide).toContain("-0.0 < 0.0");
  });

  test("the defer example prints body, inner, outer and states LIFO and no panic/exit", () => {
    const deferSection = section(guide, "### Cleanup with defer");
    expect(deferSection).toContain("with-connection");
    expect(deferSection).toContain("LIFO");
    expect(deferSection).toMatch(/does\s+not\s+run\s+on\s+`panic`\s+or\s+`exit`/);

    const deferBlock = fences(deferSection).find((f) =>
      f.body.includes('defer println("outer")'),
    );
    expect(deferBlock).toBeDefined();
    expect(deferBlock!.lang).toBe("menard");
    const r = runMain(deferBlock!.body);
    expect(r.status).toBe(0);
    expect(r.stdout).toBe("body\ninner\nouter\n");
  });

  test("the network section states native-only and typed Unsupported", () => {
    expect(guide).toContain("## Network is native-only");
    const net = section(guide, "## Network is native-only");
    expect(net).toContain("native-only");
    expect(net).toContain("`std/net`");
    expect(net).toContain("TLS");
    expect(net).toContain("`std/http`");
    expect(net).toContain("`mn inter`");
    expect(net).toContain("typed `Err(Net.Unsupported)`");
    expect(net).toContain("Err(NetErr(Unsupported))");
  });

  test("the Paths, JSON, and time section contains the URL helper example", () => {
    const paths = section(guide, "### Paths, JSON, and time");
    expect(paths).toContain("POSIX-only");
    expect(paths).toContain("Windows paths are out of scope");
    expect(paths).toContain("percent-encode");
    expect(paths).toContain("percent-decode");
    expect(paths).toContain("query-params");
    expect(paths).toContain("with-query");
    const block = fences(paths).find(
      (f) =>
        f.lang === "menard" &&
        f.body.includes("import std/path as Path") &&
        /\blet\s+main\b/.test(f.body),
    );
    expect(block).toBeDefined();
    expect(block!.body).toContain("Path.percent-encode");
    expect(block!.body).toContain("Path.percent-decode");
    expect(block!.body).toContain("Path.with-query");
  });

  test("the network section documents Result Err(Unsupported) and Unit close no-ops", () => {
    const net = section(guide, "## Network is native-only");
    expect(net).toContain("Result");
    expect(net).toContain("Err(Net.Unsupported)");
    expect(net).toContain("IoError.Unsupported");
    expect(net).toContain("tag 36");
    expect(net).toContain("`Unit`-returning close operations");
    expect(net).toContain("`Net.close`");
    expect(net).toContain("`Net.udp-close`");
    expect(net).toContain("`Net.tls-close`");
    expect(net).toContain("no-ops");
    expect(net).toContain("no resource to release");
    expect(net).toContain("stdlib.md#net");
  });

  test("every non-bash fenced block is marked menard or menard-fragment", () => {
    const blocks = fences(guide);
    expect(blocks.length).toBeGreaterThan(0);
    for (const block of blocks) {
      if (block.lang === "bash") continue;
      expect(["menard", "menard-fragment"]).toContain(block.lang);
    }

    const menard = blocks.filter((b) => b.lang === "menard");
    const fragments = blocks.filter((b) => b.lang === "menard-fragment");
    expect(menard.length).toBeGreaterThan(0);
    expect(fragments.length).toBeGreaterThan(0);
    expect(menard.some((b) => b.body.startsWith("import std/int as Int"))).toBe(true);
    for (const block of blocks) {
      if (/\blet\s+main\b/.test(block.body)) expect(block.lang).toBe("menard");
    }
  });

  test("every menard block compiles and every main program prints its stated output", () => {
    const menard = fences(guide).filter((b) => b.lang === "menard");
    expect(menard.length).toBeGreaterThanOrEqual(5);

    const expectedMain = [
      {
        name: "Hello world",
        marker: 'println("Hello, world!")',
        output: "Hello, world!\n",
      },
      {
        name: "read-file",
        marker: 'read-file("examples/fixtures/echo-input.txt")',
        output: "hello from echo-file fixture\n",
      },
      {
        name: "list-dir",
        marker: 'list-dir("examples/fixtures")',
        output: "echo-input.txt\n",
      },
      {
        name: "mutation",
        marker: 'println("sum is ", total)',
        output: "sum is 55\n",
      },
      {
        name: "defer",
        marker: 'defer println("outer")',
        output: "body\ninner\nouter\n",
      },
      {
        name: "calendar",
        marker: "add-months(jan31, 1)",
        output:
          "2024-02-29T12:00:00.000Z\n4\n1970-01-01T00:00:00.000Z\n",
      },
      {
        name: "path URL helpers",
        marker: "Path.with-query",
        output:
          "a%20b%2Fc\na b/c\nhttps://user@[::1]:8080/search?q=menard%20lang&page=2#top\n",
      },
    ];
    const used = new Set<string>();
    let mainCount = 0;

    for (const block of menard) {
      expectCompiles(block.body);
      if (!/\blet\s+main\b/.test(block.body)) continue;
      mainCount++;
      const expected = expectedMain.find((e) => block.body.includes(e.marker));
      expect(expected).toBeDefined();
      used.add(expected!.name);
      const r = runMain(block.body);
      expect(r.status).toBe(0);
      expect(r.stderr).not.toContain("panic");
      expect(r.stdout).toBe(expected!.output);
    }

    expect(mainCount).toBe(expectedMain.length);
    for (const entry of expectedMain) expect(used.has(entry.name)).toBe(true);
  });

  test("guide and examples README links resolve and listed files exist", () => {
    checkLinks(guidePath, guide);
    checkLinks(examplesReadmePath, examplesReadme);

    const nextSteps = section(guide, "## Next steps");
    const nextRefs = [...nextSteps.matchAll(/`([^`]+)`/g)]
      .map((m) => m[1]!)
      .filter((t) => /\.(?:mnd|md)$/.test(t) || /^[\w./-]+\/$/.test(t))
      .map((t) => t.replace(/^\.\//, "").replace(/^examples\//, ""));
    expect(nextRefs).toContain("sc.mnd");
    for (const ref of nextRefs) {
      expect(existsSync(join(root, "examples", ref))).toBe(true);
    }

    const rows = examplesReadme.split("\n").filter((l) => l.startsWith("|"));
    const dataRows = rows.filter(
      (l) => !/^\|\s*:?-{2,}/.test(l) && !/^\|\s*File\s*\|/.test(l),
    );
    expect(dataRows.length).toBeGreaterThan(0);
    const listed: string[] = [];
    for (const row of dataRows) {
      const firstCell = row.split("|")[1] ?? "";
      const tokens = [...firstCell.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);
      expect(tokens.length).toBeGreaterThan(0);
      for (const token of tokens) {
        listed.push(token);
        expect(existsSync(join(root, "examples", token))).toBe(true);
      }
    }
    expect(listed).toContain("mod-main.mnd");
    expect(listed).toContain("mod-util.mnd");
    expect(listed).toContain("ffi/sqlite/");
  });
  test("every module mentioned in the guide links to its stdlib section", () => {
    const slugs = headingSlugs(stdlib);
    const slugFor = (module: string): string => {
      const heading = moduleHeadings[`std/${module}`];
      expect(heading).toBeDefined();
      const slug = headingSlugs(`## ${heading}`)[0]!;
      expect(slugs).toContain(slug);
      return slug;
    };
    const prose = stripFences(guide);
    const linkPattern =
      /\[`std\/([a-z][a-z0-9-]*)`\]\(stdlib\.md#([a-z0-9-]+)\)/g;
    const mentions = [...prose.matchAll(/\bstd\/([a-z][a-z0-9-]*)/g)].map(
      (match) => match[1]!,
    );
    expect(mentions.length).toBeGreaterThan(0);
    let linked = 0;
    for (const match of prose.matchAll(linkPattern)) {
      const module = match[1]!;
      expect(match[2]!).toBe(slugFor(module));
      linked += 1;
    }
    expect(linked).toBeGreaterThan(0);
    const stripped = prose.replace(linkPattern, "MODULE_LINK");
    expect([...stripped.matchAll(/\bstd\/[a-z][a-z0-9-]*/g)]).toEqual([]);
  });

});
