import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const root = join(import.meta.dir, "..", "..");
const guidePath = join(root, "docs/guide.md");
const examplesReadmePath = join(root, "examples/README.md");
const guide = readFileSync(guidePath, "utf8");
const examplesReadme = readFileSync(examplesReadmePath, "utf8");

type Fence = { lang: string; body: string };

function fences(md: string): Fence[] {
  return [...md.matchAll(/^```([^\n`]*)\n([\s\S]*?)^```$/gm)].map((m) => ({
    lang: m[1]!.trim(),
    body: m[2]!,
  }));
}

function stripFences(md: string): string {
  return md.replace(/^```[^\n`]*\n[\s\S]*?^```$/gm, "");
}

function section(md: string, heading: string): string {
  const start = md.indexOf(heading);
  expect(start).toBeGreaterThanOrEqual(0);
  const bodyStart = start + heading.length;
  const rest = md.slice(bodyStart);
  const next = rest.search(/\n#{1,6} /);
  return md.slice(start, next >= 0 ? bodyStart + next : md.length);
}

function headingSlugs(md: string): string[] {
  const slugs: string[] = [];
  for (const line of md.split("\n")) {
    const m = line.match(/^#{1,6}\s+(.*)$/);
    if (!m) continue;
    slugs.push(
      m[1]!
        .toLowerCase()
        .replace(/[`*_~]/g, "")
        .replace(/[^a-z0-9 -]/g, "")
        .trim()
        .replace(/\s+/g, "-"),
    );
  }
  return slugs;
}

function explicitAnchors(md: string): string[] {
  return [...md.matchAll(/<a\b[^>]*\b(?:id|name)="([^"]+)"/g)].map((m) => m[1]!);
}

function markdownLinks(md: string): string[] {
  const prose = stripFences(md);
  return [...prose.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)].map((m) => m[1]!.trim());
}

function withTempSource<T>(source: string, fn: (file: string) => T): T {
  const dir = mkdtempSync(join(tmpdir(), "menard-docs-"));
  const file = join(dir, "snippet.mnd");
  try {
    writeFileSync(file, source);
    return fn(file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

type RunResult = { status: number | null; stdout: string; stderr: string };

function runCheck(source: string): RunResult {
  return withTempSource(source, (file) => {
    const r = spawnSync(
      process.execPath,
      ["run", "host/src/cli/menard.ts", "check", file],
      { cwd: root, encoding: "utf8", timeout: 30_000 },
    );
    return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
  });
}

function runMain(source: string): RunResult {
  return withTempSource(source, (file) => {
    const r = spawnSync(
      process.execPath,
      ["run", "host/src/cli/menard.ts", "run", file],
      { cwd: root, encoding: "utf8", timeout: 30_000 },
    );
    return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
  });
}

function expectCompiles(source: string): void {
  const r = runCheck(source);
  expect(r.status).toBe(0);
  expect(r.stdout).toBe("");
  expect(r.stderr).toBe("");
}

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
        name: "mutation",
        marker: 'println("sum is ", total)',
        output: "sum is 55\n",
      },
      {
        name: "defer",
        marker: 'defer println("outer")',
        output: "body\ninner\nouter\n",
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
    for (const [file, text] of [
      [guidePath, guide],
      [examplesReadmePath, examplesReadme],
    ] as const) {
      for (const raw of markdownLinks(text)) {
        const target = raw.split(/\s+/)[0]!;
        if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("//")) continue;
        const hash = target.indexOf("#");
        const pathPart = hash >= 0 ? target.slice(0, hash) : target;
        const anchor =
          hash >= 0 ? decodeURIComponent(target.slice(hash + 1)) : "";
        const targetPath =
          pathPart === ""
            ? file
            : resolve(dirname(file), decodeURIComponent(pathPart));
        expect(existsSync(targetPath)).toBe(true);
        if (anchor && targetPath.endsWith(".md")) {
          const targetMd = readFileSync(targetPath, "utf8");
          const anchors = new Set([
            ...headingSlugs(targetMd),
            ...explicitAnchors(targetMd),
          ]);
          expect(anchors.has(anchor)).toBe(true);
        }
      }
    }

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
});
