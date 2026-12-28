import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { headingSlugs, stripFences } from "../../docs/harness.ts";

const root = join(import.meta.dir, "..", "..", "..");
const stdlibPath = join(root, "docs/stdlib.md");
const guidePath = join(root, "docs/guide.md");
const docsTool = join(root, "src/tools/docs.mnd");
const stdlib = readFileSync(stdlibPath, "utf8");
const guide = readFileSync(guidePath, "utf8");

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

type LiveDecl = {
  module: string;
  name: string;
  signature: string;
  summary: string;
  tests: string[];
};

function runDocs(args: string[]) {
  return spawnSync(
    process.execPath,
    ["run", "host/src/cli/menard.ts", "run", "src/tools/docs.mnd", "--", ...args],
    { cwd: root, encoding: "utf8", timeout: 60_000 },
  );
}

function parseScan(stdout: string): LiveDecl[] {
  return stdout
    .trim()
    .split(/\n\n+/)
    .filter((block) => block.includes("module: "))
    .map((block) => {
      const decl: LiveDecl = {
        module: "",
        name: "",
        signature: "",
        summary: "",
        tests: [],
      };
      for (const line of block.split("\n")) {
        if (line.startsWith("module: ")) decl.module = line.slice(8);
        else if (line.startsWith("name: ")) decl.name = line.slice(6);
        else if (line.startsWith("signature: ")) decl.signature = line.slice(11);
        else if (line.startsWith("summary: ")) decl.summary = line.slice(9);
        else if (line.startsWith("@test")) decl.tests.push(line);
      }
      return decl;
    });
}

const scan = runDocs(["stdlib"]);
if (scan.status !== 0) {
  throw new Error(`stdlib docs scan failed: ${scan.stderr || scan.stdout}`);
}
const live = parseScan(scan.stdout);

function sectionBody(markdown: string, heading: string): string {
  const marker = `\n## ${heading}\n`;
  const start = markdown.indexOf(marker);
  expect(start).toBeGreaterThanOrEqual(0);
  const bodyStart = start + marker.length;
  const rest = markdown.slice(bodyStart);
  const next = rest.search(/\n## /);
  return next >= 0 ? rest.slice(0, next) : rest;
}

function collapse(text: string): string {
  return text.replace(/\\\|/g, "|").replace(/\s+/g, " ").trim();
}

type DocRow = { signature: string; summary: string };

function documentedRows(section: string): DocRow[] {
  const rows: DocRow[] = [];
  for (const line of section.split("\n")) {
    if (line.startsWith("|")) {
      const cells = line
        .split(/(?<!\\)\|/)
        .slice(1, -1)
        .map((cell) => cell.trim());
      if (cells.length >= 4 && cells[2]!.startsWith("`") && cells[2]!.endsWith("`")) {
        rows.push({
          signature: cells[2]!.slice(1, -1).replace(/\\\|/g, "|"),
          summary: collapse(cells[3]!),
        });
      }
    }
    const bullet = line.match(/^- `([^`]+)` — `([^`]+)`(?: — (.*))?$/);
    if (bullet) {
      rows.push({
        signature: bullet[2]!,
        summary: collapse(bullet[3] ?? ""),
      });
    }
  }
  return rows;
}

function escapeForMnd(value: string): string {
  return JSON.stringify(value);
}

function runCatalogue(dir: string, docPath: string) {
  return runDocs(["catalogue", dir, docPath]);
}

function catalogueProbe(workDir: string, dir: string, docPath: string) {
  const probePath = join(workDir, "probe.mnd");
  const source = [
    "import std/io",
    `import ${escapeForMnd(docsTool)} as Docs`,
    "let main() -> Int =",
    `  if (Docs.catalogue-ok(${escapeForMnd(dir)}, read-file(${escapeForMnd(docPath)}) ?? "")) -> 0 | 1`,
    "",
  ].join("\n");
  writeFileSync(probePath, source);
  return spawnSync(
    process.execPath,
    ["run", "host/src/cli/menard.ts", "run", probePath],
    { cwd: root, encoding: "utf8", timeout: 60_000 },
  );
}

describe("DOC-06 stdlib catalogue", () => {
  test("every live pub declaration and canonical signature is in docs/stdlib.md", () => {
    expect(scan.stderr).toBe("");
    expect(scan.stdout).not.toContain("error: ");
    expect(live.length).toBeGreaterThan(400);
    expect(scan.stdout).toContain("name: list-dir\n");
    for (const module of Object.keys(moduleHeadings)) {
      expect(live.some((decl) => decl.module === module)).toBe(true);
    }

    const catalogue = runDocs(["--check", "docs/stdlib.md"]);
    expect(catalogue.status).toBe(0);
    expect(catalogue.stdout).toBe("");
    expect(catalogue.stderr).toBe("");

    for (const [module, heading] of Object.entries(moduleHeadings)) {
      const body = sectionBody(stdlib, heading);
      const spans = [...body.matchAll(/`([^`]*)`/g)].map((m) =>
        m[1]!.replace(/\\\|/g, "|"),
      );
      for (const decl of live.filter((candidate) => candidate.module === module)) {
        expect(spans).toContain(decl.signature);
      }
    }

    const signaturesFor = (module: string) =>
      new Set(
        live
          .filter((decl) => decl.module === module)
          .map((decl) => decl.signature),
      );
    for (const sig of [
      "f<(a: Float, b: Float) -> Bool",
      "f<=(a: Float, b: Float) -> Bool",
      "f>(a: Float, b: Float) -> Bool",
      "f>=(a: Float, b: Float) -> Bool",
    ]) {
      expect(signaturesFor("std/float").has(sig)).toBe(true);
    }
    expect(sectionBody(stdlib, "Float")).toContain("total order");
    expect(sectionBody(stdlib, "Set")).toContain("`union(");
    expect(sectionBody(stdlib, "Random")).toContain("`shuffle(");
    expect(sectionBody(stdlib, "Net")).toContain("`tls-client(");
    expect(sectionBody(stdlib, "Http / Rest")).toContain("`request(");
    expect(sectionBody(stdlib, "Supervisor")).toContain("`supervise(");
  });

  test("catalogue check fails on a missing pub and on a changed signature", () => {
    const dir = mkdtempSync(join(tmpdir(), "menard-catalogue-"));
    try {
      const fixtureDir = join(dir, "stdlib");
      mkdirSync(fixtureDir);
      const source = [
        "; @module std/widget",
        "; @stable",
        "",
        "; Add two integers.",
        "; @test add(1, 2) => 3",
        "pub let add(a: Int, b: Int) -> Int = a + b",
        "",
        "; A widget.",
        "pub record Widget {",
        "  name: Str",
        "}",
        "",
      ].join("\n");
      const widgetPath = join(fixtureDir, "widget.mnd");
      writeFileSync(widgetPath, source);

      const goodDoc = [
        "# Reference",
        "",
        "## Widget",
        "",
        "| Call | Notes | Canonical signature | Doc-comment summary |",
        "| --- | --- | --- | --- |",
        "| `add(a, b)` | Add two integers. | `add(a: Int, b: Int) -> Int` | Add two integers. |",
        "| `Widget` | A widget. | `record Widget { name: Str }` | A widget. |",
        "",
      ].join("\n");
      const docPath = join(dir, "stdlib.md");
      writeFileSync(docPath, goodDoc);

      const ok = runCatalogue(fixtureDir, docPath);
      expect(ok.status).toBe(0);
      expect(ok.stdout).toBe("");
      expect(ok.stderr).toBe("");
      expect(catalogueProbe(dir, fixtureDir, docPath).status).toBe(0);

      const missingDoc = goodDoc
        .split("\n")
        .filter((line) => !line.includes("`add(a, b)`"))
        .join("\n");
      writeFileSync(docPath, missingDoc);
      const missing = runCatalogue(fixtureDir, docPath);
      expect(missing.status).toBe(1);
      expect(missing.stdout + missing.stderr).toContain("std/widget add");
      expect(missing.stdout + missing.stderr).toContain(
        "missing signature add(a: Int, b: Int) -> Int",
      );
      expect(catalogueProbe(dir, fixtureDir, docPath).status).toBe(1);

      writeFileSync(docPath, goodDoc);
      const changedSource = source.replace(
        "pub let add(a: Int, b: Int) -> Int = a + b",
        "pub let add(a: Float, b: Int) -> Int = a + b",
      );
      writeFileSync(widgetPath, changedSource);
      const changed = runCatalogue(fixtureDir, docPath);
      expect(changed.status).toBe(1);
      const changedText = changed.stdout + changed.stderr;
      expect(changedText).toContain("changed signature");
      expect(changedText).toContain("add(a: Float, b: Int) -> Int");
      expect(changedText).toContain("add(a: Int, b: Int) -> Int");

      writeFileSync(widgetPath, source);
      const staleDoc = goodDoc.replace(
        "| `Widget` | A widget. | `record Widget { name: Str }` | A widget. |",
        "| `Widget` | A widget. | `record Widget { name: Str }` | A widget. |\n" +
          "| `gone(x)` | Gone. | `gone(x: Int) -> Int` | Gone. |",
      );
      writeFileSync(docPath, staleDoc);
      const stale = runCatalogue(fixtureDir, docPath);
      expect(stale.status).toBe(1);
      expect(stale.stdout + stale.stderr).toContain(
        "stale signature gone(x: Int) -> Int",
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("doc-comment summaries, doctests, and skipped native tests match the reference", () => {
    for (const heading of new Set(Object.values(moduleHeadings))) {
      const modules = Object.entries(moduleHeadings)
        .filter(([, candidate]) => candidate === heading)
        .map(([module]) => module);
      const documented = new Map<string, string[]>();
      for (const row of documentedRows(sectionBody(stdlib, heading))) {
        const summaries = documented.get(row.signature) ?? [];
        summaries.push(row.summary);
        documented.set(row.signature, summaries);
      }
      const declarations = live.filter((decl) => modules.includes(decl.module));
      for (const decl of declarations) {
        expect(documented.get(decl.signature)).toContain(collapse(decl.summary));
      }
      const liveSignatures = [...new Set(declarations.map((decl) => decl.signature))].sort();
      expect([...documented.keys()].sort()).toEqual(liveSignatures);
    }

    const bulletMarkers = [
      ...stdlib.matchAll(/^- `([a-z0-9-]+)`: `(@test[^`]*)`/gm),
    ];
    expect(bulletMarkers.length).toBeGreaterThan(0);
    for (const match of bulletMarkers) {
      const name = match[1]!;
      const marker = match[2]!;
      expect(marker === "@test" || marker === "@test-native").toBe(true);
      expect(
        live.some(
          (decl) =>
            decl.name === name &&
            decl.tests.some((line) => line.startsWith(marker)),
        ),
      ).toBe(true);
    }

    const documentedNative = new Set<string>();
    for (const [module, heading] of [
      ["std/net", "Net"],
      ["std/http", "Http / Rest"],
    ] as const) {
      for (const line of sectionBody(stdlib, heading).split("\n")) {
        if (!line.startsWith("- `") || !line.includes("@test-native")) continue;
        expect(line).toContain("**skipped**");
        expect(line).toContain("native only");
        expect(line.toLowerCase()).not.toContain("passed");
        const match = line.match(
          /^- `([a-z0-9-]+)`: `@test-native` — \*\*skipped\*\* \(native only\)\.$/,
        );
        expect(match).not.toBeNull();
        const name = match![1]!;
        documentedNative.add(`${module}/${name}`);
        const decl = live.find(
          (candidate) => candidate.module === module && candidate.name === name,
        );
        expect(decl).toBeDefined();
        expect(decl!.tests).toContain("@test-native");
      }
    }
    const liveNative = new Set(
      live
        .filter(
          (decl) =>
            (decl.module === "std/net" || decl.module === "std/http") &&
            decl.tests.includes("@test-native"),
        )
        .map((decl) => `${decl.module}/${decl.name}`),
    );
    expect(documentedNative.size).toBeGreaterThan(0);
    expect([...documentedNative].sort()).toEqual([...liveNative].sort());

    const removedParser = "Int" + "." + "parse";
    expect(stdlib).not.toContain(removedParser);
    expect(stdlib).toContain("Int.from-str");
    expect(sectionBody(stdlib, "Int")).toContain("only integer parser");
  });

  test("complexity, conventions, tiers, and native-only boundary are true and linked", () => {
    const preamble = collapse(stdlib.slice(0, stdlib.indexOf("\n## ")));
    expect(preamble).toContain("pipe feeds the last parameter");
    for (const collection of ["List", "Map", "Set", "Maybe", "Result", "String"]) {
      expect(preamble).toContain(`\`${collection}\``);
    }
    expect(preamble).toContain("cell first");
    expect(preamble).toContain("`StringBuffer`");
    expect(preamble).toContain("`Ref`");
    expect(preamble).toContain("descriptor first");
    expect(preamble).toContain("write(fd, data)");
    expect(preamble).toContain("write-line(fd, data)");
    expect(preamble).toContain("path or URL last");
    expect(preamble).toContain("join(segment, path)");
    expect(preamble).toContain("with-query(params, url)");
    expect(preamble).toContain("path first");
    expect(preamble).toContain("list-dir(path)");
    expect(preamble).toContain("read-file(path)");
    expect(preamble).toContain("write-file(path, data)");
    expect(preamble).toContain("map-set");
    expect(preamble).toContain("map-get");
    expect(preamble).toContain("map-keys");
    expect(preamble).toContain("documented separately");
    expect(preamble).toContain("`?` propagates the failure");
    expect(preamble).toContain("??");
    expect(preamble).toContain("fallback");
    expect(preamble).toContain("menard-spec.md#27-modules-exports-and-foreign-functions");
    expect(preamble).toContain("menard-spec.md#283-the-standard-library");
    expect(preamble).toContain("(#stability-tiers)");
    expect(preamble).toContain("(#native-only-boundary)");

    const slugs = headingSlugs(stdlib);
    expect(slugs).toContain("stability-tiers");
    expect(slugs).toContain("native-only-boundary");

    const tiers = sectionBody(stdlib, "Stability tiers");
    expect(tiers).toContain("- **Stable:**");
    expect(tiers).toContain("- **Experimental:**");
    expect(tiers).toContain("- **Internal:**");

    const boundaryStart = stdlib.indexOf("### Native-only boundary");
    expect(boundaryStart).toBeGreaterThanOrEqual(0);
    const boundaryEnd = stdlib.indexOf("\n## ", boundaryStart);
    const boundary = collapse(stdlib.slice(boundaryStart, boundaryEnd));
    expect(boundary).toContain("`std/net`");
    expect(boundary).toContain("`std/http`");
    expect(boundary).toContain("`std/rest`");
    expect(boundary).toContain("TLS");
    expect(boundary).toContain("native-only");
    expect(boundary).toContain("`Err(Unsupported)`");

    const complexity = collapse(sectionBody(stdlib, "Complexity and determinism"));
    expect(complexity).toContain(
      "`List.sort` and `List.sort-by` are stable top-down merge sorts, `O(n log n)`",
    );
    expect(complexity).toContain("`List.append`");
    expect(complexity).toContain("`O(n)`");
    expect(complexity).toContain("persistent ordered AVL");
    expect(complexity).toContain("`O(log n)`");
    expect(complexity).toContain("`compare` key order");
    expect(complexity).toContain("`String.chars`");
    expect(complexity).toContain("`Json.decode`");
    expect(complexity).toContain("`Limits`");
    expect(complexity).toContain("`std/net` `read`, `tls-read`, and `udp-recv`");
    expect(complexity).toContain("`std/http`");

    const float = collapse(sectionBody(stdlib, "Float"));
    for (const sig of [
      "`f<(a: Float, b: Float) -> Bool`",
      "`f<=(a: Float, b: Float) -> Bool`",
      "`f>(a: Float, b: Float) -> Bool`",
      "`f>=(a: Float, b: Float) -> Bool`",
    ]) {
      expect(float).toContain(sig);
    }
    expect(float).toContain("total order");
    expect(float).toContain("there is no `Float.compare`");

    expect(collapse(sectionBody(stdlib, "Random"))).toContain("not cryptographic");

    const net = collapse(sectionBody(stdlib, "Net"));
    expect(net).toMatch(/native[- ]only/i);
    expect(net).toContain("TLS");
    expect(net).toContain("`Err(Unsupported)`");
    const http = collapse(sectionBody(stdlib, "Http / Rest"));
    expect(http).toMatch(/native[- ]only/i);
    expect(http).toContain("Err(NetErr(Unsupported))");
    expect(http).toContain("`Limits`");
  });

  test("guide links every module it mentions to its stdlib section", () => {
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
    const mentions = [
      ...prose.matchAll(/\bstd\/([a-z][a-z0-9-]*)/g),
    ].map((match) => match[1]!);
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
