/**
 * TOOL-05 T3: documentation model and search index (`src/doc/model.mnd`).
 *
 * Covers root discovery, stdlib coverage, reader-backed signatures, source
 * spans/doctests, cross-module links through imports and re-exports, stable
 * ordering, mtime cache reuse, and escaped search JSON.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const ROOT = join(import.meta.dir, "../..");
const HOST = join(ROOT, "host/src/cli/menard.ts");
const PROBE = join(ROOT, "tests/tool/doc-model-probe.mnd");

type Link = { name: string; module: string; anchor: string };

type Decl = {
  name: string;
  kind: string;
  signature: string;
  summary: string;
  docs: string[];
  tests: string[];
  line: number;
  "end-line": number;
  refs: string[];
  links: Link[];
};

type DocImport = {
  spec: string;
  alias: string;
  module: string;
  reexport: boolean;
  names: string[];
  line: number;
};

type ModuleDoc = {
  module: string;
  path: string;
  root: string;
  tier: string;
  summary: string;
  header: string[];
  decls: Decl[];
  imports: DocImport[];
  errors: { line: number; message: string }[];
  "line-count": number;
  mtime: number;
};

type Model = {
  version: number;
  roots: { name: string; dir: string }[];
  modules: ModuleDoc[];
  search: { name: string; kind: string; module: string; summary: string; url: string }[];
  "search-json": string;
  rebuilt: string[];
  reparsed: string[];
};

type Summary = {
  version: number;
  "module-count": number;
  "search-count": number;
  "module-ids": string[];
  rebuilt: string[];
  reparsed: string[];
};

type Change = {
  "before-version": number;
  "after-version": number;
  rebuilt: string[];
  reparsed: string[];
  "rebuilt-docs": ModuleDoc[];
};

const tempDirs: string[] = [];

function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

function writeFixture(files: Record<string, string>): string {
  const base = tempDir("menard-doc-model-");
  for (const [rel, content] of Object.entries(files)) {
    const path = join(base, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  return base;
}

function probe<T>(args: string[], timeout = 60_000): T {
  const r = spawnSync("bun", [HOST, "run", PROBE, "--", ...args], {
    cwd: ROOT,
    encoding: "utf-8",
    timeout,
  });
  expect(r.status, r.stderr).toBe(0);
  return JSON.parse(r.stdout) as T;
}

const BASE_FILES: Record<string, string> = {
  "stdlib/base.mnd": `; Base module.
; @module std/base
; @stable

; A point in the plane.
pub record Point {
  x: Int
  y: Int
}

; Make a point.
; @test make(1, 2) => Point(1, 2)
pub let make(x: Int, y: Int) -> Point = Point(x, y)
`,
  "stdlib/reexport.mnd": `; @module std/reexport
; @stable
; Re-exports base.
pub import std/base (Point)
`,
  "stdlib/use.mnd": `; @module std/use
; @stable
; Uses base through an alias and a re-export.
import std/base as Base
import std/reexport (Point)

; A point alias check.
pub let origin() -> Base.Point = Base.Point(0, 0)

; Through the re-export.
pub let shift(p: Point) -> Point = p
`,
  "stdlib/other.mnd": `; Unrelated "quoted" \\ module.
; @module std/other
; @stable
pub let other() -> Int = 1
`,
};

describe("documentation model", () => {
  test("covers every stdlib module in deterministic sorted order", () => {
    const base = tempDir("menard-doc-model-stdlib-");
    cpSync(join(ROOT, "stdlib"), join(base, "stdlib"), { recursive: true });
    const model = probe<Model>(["build", base], 60_000);

    const expectedIds = readdirSync(join(ROOT, "stdlib"))
      .filter((name) => name.endsWith(".mnd") && !name.endsWith(".test.mnd"))
      .map((name) => `std/${name.slice(0, -".mnd".length)}`)
      .sort();
    const ids = model.modules.map((m) => m.module);
    expect(ids).toEqual(expectedIds);
    expect(ids.length).toBeGreaterThanOrEqual(30);
    expect(model.modules.every((m) => m.errors.length === 0)).toBe(true);
    expect(model.modules.every((m) => m.path.startsWith("stdlib/"))).toBe(true);
    expect(model.search.some((e) => e.kind === "let" && e.module === "std/list")).toBe(true);

    const list = model.modules.find((m) => m.module === "std/list")!;
    expect(list.decls.find((d) => d.name === "append")!.signature).toBe(
      "append[a](extra: List a, xs: List a) -> List a",
    );
    const strings = model.modules.find((m) => m.module === "std/string")!;
    expect(strings.decls.find((d) => d.name === "slice")!.signature).toBe(
      "slice(start: Int, len: Int, s: Str) -> Str",
    );
    const http = model.modules.find((m) => m.module === "std/http")!;
    expect(http.decls.find((d) => d.name === "Limits")!.signature).toBe(
      "record Limits { max-request-line: Int, max-header-block: Int, max-headers: Int, max-body: Int }",
    );
    const io = model.modules.find((m) => m.module === "std/io")!;
    expect(io.decls.find((d) => d.name === "IoError")!.signature).toBe(
      "type IoError = NotFound | Permission | Exists | IsADirectory | NotADirectory | InvalidPath | TooLarge | Timeout | TlsVerifyFailed | Unsupported | TlsHandshakeFailed | Other(Int)",
    );
  }, 60_000);

  test("extracts docs, doctests, spans, cross-module links and re-exports", () => {
    const base = writeFixture({
      ...BASE_FILES,
      "app.mnd": `; Project entry module.
; @module app
; @stable
; Project root module.
pub let main() -> Int = 0
`,
      "tests/included.mnd": `; Ignored test file.
; @module tests/included
; @stable
pub let ignored() -> Int = 1
`,
      "build/ignored.mnd": `; Ignored build file.
; @module build/ignored
; @stable
pub let ignored() -> Int = 1
`,
      ".hidden/ignored.mnd": `; Ignored hidden file.
; @module hidden/ignored
; @stable
pub let ignored() -> Int = 1
`,
    });
    const model = probe<Model>(["build", base]);
    expect(model.modules.map((m) => m.module)).toEqual([
      "app",
      "std/base",
      "std/other",
      "std/reexport",
      "std/use",
    ]);

    const baseModule = model.modules.find((m) => m.module === "std/base")!;
    expect(baseModule.tier).toBe("@stable");
    expect(baseModule.summary).toBe("Base module.");
    expect(baseModule.header).toEqual(["Base module.", "@module std/base", "@stable"]);
    expect(baseModule["line-count"]).toBe(13);
    const point = baseModule.decls.find((d) => d.name === "Point")!;
    expect(point.kind).toBe("record");
    expect(point.signature).toBe("record Point { x: Int, y: Int }");
    expect(point.summary).toBe("A point in the plane.");
    expect([point.line, point["end-line"]]).toEqual([6, 9]);
    const make = baseModule.decls.find((d) => d.name === "make")!;
    expect(make.signature).toBe("make(x: Int, y: Int) -> Point");
    expect(make.tests).toEqual(["@test make(1, 2) => Point(1, 2)"]);
    expect(make.links).toEqual([{ name: "Point", module: "std/base", anchor: "Point" }]);

    const use = model.modules.find((m) => m.module === "std/use")!;
    expect(use.imports.map((i) => [i.spec, i.alias, i.module])).toEqual([
      ["std/base", "Base", "std/base"],
      ["std/reexport", "", "std/reexport"],
    ]);
    expect(use.imports[1]!.names).toEqual(["Point"]);
    const origin = use.decls.find((d) => d.name === "origin")!;
    expect(origin.signature).toBe("origin() -> Base.Point");
    expect(origin.links).toEqual([{ name: "Point", module: "std/base", anchor: "Point" }]);
    const shift = use.decls.find((d) => d.name === "shift")!;
    expect(shift.links).toEqual([{ name: "Point", module: "std/base", anchor: "Point" }]);

    const reexport = model.modules.find((m) => m.module === "std/reexport")!;
    expect(reexport.imports[0]).toMatchObject({
      spec: "std/base",
      module: "std/base",
      reexport: true,
      names: ["Point"],
    });

    // Deterministic snapshots: rebuilding yields byte-identical module order
    // and search index.
    const again = probe<Model>(["build", base]);
    expect(again.modules).toEqual(model.modules);
    expect(again.search).toEqual(model.search);
    expect(again["search-json"]).toBe(model["search-json"]);
  });

  test("escapes quotes and backslashes in search JSON", () => {
    const base = writeFixture({
      "stdlib/other.mnd": `; Unrelated "quoted" \\ module.
; @module std/other
; @stable
pub let other() -> Int = 1
`,
    });
    const model = probe<Model>(["build", base]);
    const raw = model["search-json"];
    expect(raw).toContain('\\"quoted\\"');
    expect(raw).toContain("\\\\");
    const parsed = JSON.parse(raw) as { kind: string; name: string; module: string; summary: string; url: string }[];
    const moduleEntry = parsed.find((e) => e.kind === "module" && e.module === "std/other")!;
    expect(moduleEntry.summary).toBe('Unrelated "quoted" \\ module.');
    expect(moduleEntry.url).toBe("module/std/other");
    expect(parsed.find((e) => e.name === "other")!.url).toBe("module/std/other#other");
  });

  test("reuses unchanged modules and rebuilds a changed module plus dependents", () => {
    const base = writeFixture(BASE_FILES);

    const unchanged = probe<{ before: Summary; after: Summary; "after-rebuilt-docs": ModuleDoc[] }>([
      "refresh",
      base,
    ]);
    expect(unchanged.before.version).toBe(1);
    expect(unchanged.before.reparsed.length).toBe(4);
    expect(unchanged.after.version).toBe(1);
    expect(unchanged.after.rebuilt).toEqual([]);
    expect(unchanged.after.reparsed).toEqual([]);
    expect(unchanged["after-rebuilt-docs"]).toEqual([]);

    const changedContent = join(tempDir("menard-doc-model-change-"), "base.mnd");
    writeFileSync(changedContent, `${BASE_FILES["stdlib/base.mnd"]}\n; Extra line.\n`);
    const changed = probe<Change>(["change", base, "stdlib/base.mnd", changedContent]);
    expect(changed["before-version"]).toBe(1);
    expect(changed["after-version"]).toBe(2);
    expect(changed.reparsed).toEqual(["std/base"]);
    expect(changed.rebuilt).toEqual(["std/base", "std/reexport", "std/use"]);
    expect(changed.rebuilt).not.toContain("std/other");
    expect(changed["rebuilt-docs"].map((m) => m.module)).toEqual([
      "std/base",
      "std/reexport",
      "std/use",
    ]);
    const make = changed["rebuilt-docs"][0]!.decls.find((d) => d.name === "make")!;
    expect(make.links).toEqual([{ name: "Point", module: "std/base", anchor: "Point" }]);
  });
});
