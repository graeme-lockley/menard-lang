/**
 * TOOL-05 T5: deterministic static documentation writer (`src/doc/static.mnd`).
 *
 * Compares a small golden tree, asserts relative links resolve under a
 * `file://` style resolution, checks deterministic LF/UTF-8 bytes, the
 * file:// search index and that unrelated destination files are untouched.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import vm from "node:vm";

const ROOT = join(import.meta.dir, "../..");
const HOST = join(ROOT, "host/src/cli/menard.ts");
const PROBE = join(ROOT, "tests/tool/doc-static-probe.mnd");
const GOLDEN = join(ROOT, "tests/tool/doc-static-golden");

const FILES: Record<string, string> = {
  "stdlib/beta.mnd": `; Beta module.
; @module std/beta
; @stable

; A beta point.
pub record Beta {
  value: Int
}
`,
  "stdlib/alpha.mnd": `; Alpha module.
; @module std/alpha
; @stable
import std/beta

; Alpha adds one.
; @test alpha(1) => 2
pub let alpha(x: Int) -> Int = x + 1

; Uses a Beta value.
pub let use-beta(b: Beta) -> Int = b.value
`,
  "assets/doc/style.css": "body { color: #123; }\n",
  "assets/doc/search.js": "(function(){ globalThis.search = 1; })();\n",
  "assets/doc/app.js": "(function(){ globalThis.app = 1; })();\n",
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

function writeFixture(files = FILES): string {
  const base = tempDir("menard-doc-static-");
  for (const [rel, content] of Object.entries(files)) {
    const path = join(base, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  return base;
}

type WriteResult = { ok: boolean; count?: number; error?: string };

function writeStatic(base: string, out: string): WriteResult {
  const r = spawnSync("bun", [HOST, "run", PROBE, "--", base, out], {
    cwd: ROOT,
    encoding: "utf-8",
    timeout: 60_000,
  });
  expect(r.status, r.stderr).toBe(0);
  return JSON.parse(r.stdout) as WriteResult;
}

function walkTree(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  function walk(current: string): void {
    for (const name of readdirSync(current).sort()) {
      const full = join(current, name);
      const st = statSync(full);
      if (st.isDirectory()) {
        walk(full);
      } else {
        out[relative(dir, full).split("\\").join("/")] = readFileSync(full, "utf-8");
      }
    }
  }
  walk(dir);
  return out;
}

function sortedKeys(obj: Record<string, string>): string[] {
  return Object.keys(obj).sort();
}

describe("static documentation output", () => {
  test("matches the small golden tree exactly", () => {
    const base = writeFixture();
    const out = tempDir("menard-doc-static-out-");
    const result = writeStatic(base, out);
    expect(result).toEqual({ ok: true, count: 10 });
    const actual = walkTree(out);
    const golden = walkTree(GOLDEN);
    expect(sortedKeys(actual)).toEqual(sortedKeys(golden));
    for (const key of sortedKeys(golden)) {
      expect(actual[key], key).toBe(golden[key]);
    }
    expect(sortedKeys(actual)).toEqual([
      "assets/app.js",
      "assets/search.js",
      "assets/style.css",
      "index.html",
      "module/std/alpha.html",
      "module/std/beta.html",
      "search-index.js",
      "search.json",
      "source/std/alpha.html",
      "source/std/beta.html",
    ]);
  });

  test("is byte-deterministic, LF-only, UTF-8 and carries no timestamp", () => {
    const base = writeFixture();
    const out1 = tempDir("menard-doc-static-det1-");
    const out2 = tempDir("menard-doc-static-det2-");
    expect(writeStatic(base, out1).ok).toBe(true);
    expect(writeStatic(base, out2).ok).toBe(true);
    const tree1 = walkTree(out1);
    const tree2 = walkTree(out2);
    expect(sortedKeys(tree1)).toEqual(sortedKeys(tree2));
    const decoder = new TextDecoder("utf-8", { fatal: true });
    for (const key of sortedKeys(tree1)) {
      expect(tree1[key], key).toBe(tree2[key]);
      expect(tree1[key], key).not.toContain("\r");
      const bytes = readFileSync(join(out1, key));
      expect(decoder.decode(bytes), key).toBe(tree1[key]);
      expect(tree1[key], key).not.toMatch(/\b20\d\d-\d\d-\d\d\b/);
      expect(tree1[key], key).not.toContain("timestamp");
    }
  });

  test("has no absolute links and every relative link resolves under file://", () => {
    const base = writeFixture();
    const out = tempDir("menard-doc-static-links-");
    expect(writeStatic(base, out).ok).toBe(true);
    const tree = walkTree(out);
    const pages = sortedKeys(tree).filter((name) => name.endsWith(".html"));
    expect(pages.length).toBe(5);
    let checked = 0;
    for (const page of pages) {
      const html = tree[page];
      expect(html, page).not.toContain("http://");
      expect(html, page).not.toContain("https://");
      expect(html, page).not.toContain("href=\"/");
      expect(html, page).not.toContain("src=\"/");
      const rootMatch = html.match(/data-doc-root="([^"]*)"/);
      expect(rootMatch, page).not.toBeNull();
      const rootPrefix = rootMatch![1]!;
      expect(rootPrefix, page).toMatch(/^(?:|(?:\.\.\/)+)$/);
      const pageUrl = new URL(`file:///site/${page}`);
      for (const match of html.matchAll(/(?:href|src|data-search-url)="([^"]*)"/g)) {
        const raw = match[1]!.replace(/&amp;/g, "&");
        if (raw === "" || raw.startsWith("#")) continue;
        expect(raw, `${page} -> ${raw}`).not.toMatch(/^(?:\/|\\|file:|https?:)/);
        const target = new URL(raw, pageUrl);
        expect(target.protocol, `${page} -> ${raw}`).toBe("file:");
        expect(target.pathname.startsWith("/site/"), `${page} -> ${raw}`).toBe(true);
        const rel = decodeURIComponent(target.pathname.slice("/site/".length));
        expect(existsSync(join(out, rel)), `${page} -> ${raw} resolves to ${rel}`).toBe(true);
        expect(tree[rel], `${page} -> ${raw}`).toBeDefined();
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(30);
    expect(tree["module/std/alpha.html"]).toContain('href="../../module/std/beta.html#Beta"');
    expect(tree["module/std/alpha.html"]).toContain('href="../../source/std/alpha.html#L8"');
    expect(tree["module/std/alpha.html"]).toContain('data-doc-root="../../"');
    expect(tree["index.html"]).toContain('href="module/std/alpha.html"');
  });

  test("search-index.js supplies the same index for file:// pages", () => {
    const base = writeFixture();
    const out = tempDir("menard-doc-static-search-");
    expect(writeStatic(base, out).ok).toBe(true);
    const tree = walkTree(out);
    const raw = tree["search.json"]!.trim();
    const entries = JSON.parse(raw) as Record<string, string>[];
    expect(entries.length).toBe(5);
    const first = raw.slice(1, raw.indexOf("}") + 1);
    const keys = [...first.matchAll(/"([a-z]+)":/g)].map((m) => m[1]);
    expect(keys).toEqual(["kind", "module", "name", "summary", "url"]);
    const allEntries = [...raw.matchAll(/\{"kind"[^}]*\}/g)];
    expect(allEntries.length).toBe(entries.length);
    for (const match of allEntries) {
      const entryKeys = [...match[0].matchAll(/"([a-z]+)":/g)].map((m) => m[1]);
      expect(entryKeys).toEqual(["kind", "module", "name", "summary", "url"]);
    }
    const script = tree["search-index.js"]!;
    expect(script.startsWith("globalThis.MENARD_DOC_SEARCH_INDEX = ")).toBe(true);
    expect(script.endsWith(";\n")).toBe(true);
    const inline = JSON.parse(
      script.slice("globalThis.MENARD_DOC_SEARCH_INDEX = ".length, -2),
    );
    expect(inline).toEqual(entries);
    const context: Record<string, unknown> = {};
    context.globalThis = context;
    const searchJs = readFileSync(join(ROOT, "assets/doc/search.js"), "utf-8");
    vm.runInNewContext(script + "\n" + searchJs, context);
    const api = context.MenardDocSearch as {
      search: (index: unknown, query: string) => { name: string; module: string }[];
    };
    const loaded = context.MENARD_DOC_SEARCH_INDEX as unknown;
    expect(api.search(loaded, "beta")[0].module).toBe("std/beta");
    expect(tree["index.html"]).toContain('<script src="search-index.js"></script>');
    expect(tree["index.html"]).toContain('data-search-url="search.json"');
  });

  test("leaves unrelated files in the destination untouched", () => {
    const base = writeFixture();
    const out = tempDir("menard-doc-static-existing-");
    mkdirSync(join(out, "keep"), { recursive: true });
    writeFileSync(join(out, "unrelated.txt"), "do not touch\n");
    writeFileSync(join(out, "keep/data.txt"), "nested\n");
    writeFileSync(join(out, "index.html"), "old index\n");
    expect(writeStatic(base, out).ok).toBe(true);
    expect(readFileSync(join(out, "unrelated.txt"), "utf-8")).toBe("do not touch\n");
    expect(readFileSync(join(out, "keep/data.txt"), "utf-8")).toBe("nested\n");
    expect(readFileSync(join(out, "index.html"), "utf-8")).not.toBe("old index\n");
    expect(readFileSync(join(out, "index.html"), "utf-8")).toContain("<!doctype html>");
  });

  test("rejects unsafe module ids before writing outside the destination", () => {
    const files = {
      ...FILES,
      "stdlib/bad.mnd": `; Bad module.
; @module ../escape
; @stable

; A function.
pub let bad(x: Int) -> Int = x
`,
    };
    const base = writeFixture(files);
    const out = tempDir("menard-doc-static-bad-");
    const result = writeStatic(base, out);
    expect(result.ok).toBe(false);
    expect(result.error).toContain("invalid module id");
    expect(existsSync(join(out, "..", "escape.html"))).toBe(false);
    expect(existsSync(join(out, "module", "..", "escape.html"))).toBe(false);
  });
});
