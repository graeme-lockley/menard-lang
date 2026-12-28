/**
 * TOOL-05 T4: browser search and theme/version assets (`assets/doc/`).
 *
 * Exercises the pure search scoring/limit/timing contract and the page-relative
 * URL resolution used by static `file://` pages and the live server.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

const ROOT = join(import.meta.dir, "../..");
const SEARCH_JS = readFileSync(join(ROOT, "assets/doc/search.js"), "utf-8");
const APP_JS = readFileSync(join(ROOT, "assets/doc/app.js"), "utf-8");

type Entry = {
  name: string;
  kind: string;
  module: string;
  summary: string;
  url: string;
};

type SearchApi = {
  normalize: (value: unknown) => string;
  createIndex: (entries: Entry[]) => Entry[];
  loadIndex: (options?: { url?: string }) => Promise<Entry[]>;
  search: (index: Entry[], query: string, limit?: number) => Entry[];
};

function loadSearch(extra: Record<string, unknown> = {}): { api: SearchApi; context: Record<string, unknown> } {
  const context: Record<string, unknown> = { ...extra };
  context.globalThis = context;
  vm.runInNewContext(SEARCH_JS, context);
  return { api: context.MenardDocSearch as SearchApi, context };
}

function loadApp(bodyAttrs: Record<string, string>): {
  app: {
    resolveEntryUrl: (url: string) => string;
    boot: () => void;
  };
  context: Record<string, unknown>;
} {
  const attrs = bodyAttrs;
  const document = {
    readyState: "complete",
    documentElement: {
      setAttribute: () => {},
      removeAttribute: () => {},
      getAttribute: () => null,
    },
    body: {
      getAttribute: (name: string) => (name in attrs ? attrs[name] : null),
    },
    getElementById: () => null,
    addEventListener: () => {},
    createElement: () => ({}),
  };
  const context: Record<string, unknown> = { document };
  context.globalThis = context;
  vm.runInNewContext(SEARCH_JS, context);
  vm.runInNewContext(APP_JS, context);
  return { app: context.MenardDocApp as any, context };
}

const ENTRIES: Entry[] = [
  { name: "point", kind: "let", module: "std/geometry", summary: "make a point", url: "module/std/geometry#point" },
  { name: "point-add", kind: "let", module: "std/geometry", summary: "add two points", url: "module/std/geometry#point-add" },
  { name: "Point", kind: "record", module: "std/geometry", summary: "a point", url: "module/std/geometry#Point" },
  { name: "Point3", kind: "record", module: "std/geometry", summary: "three dimensions", url: "module/std/geometry#Point3" },
  { name: "distance", kind: "let", module: "std/point", summary: "point distance", url: "module/std/point#distance" },
  { name: "make", kind: "let", module: "std/make", summary: "build a point", url: "module/std/make#make" },
  { name: "other", kind: "let", module: "std/other", summary: "unrelated", url: "module/std/other#other" },
];

describe("documentation search assets", () => {
  test("normalizes and scores exact, prefix, module and substring matches", () => {
    const { api } = loadSearch();
    expect(api.normalize(null)).toBe("");
    expect(api.normalize("  Point ")).toBe("  point ");
    expect(api.createIndex(ENTRIES)).not.toBe(ENTRIES);
    expect(api.search(ENTRIES, "")).toEqual([]);
    expect(api.search(ENTRIES, "   ")).toEqual([]);
    const exact = api.search(ENTRIES, "point");
    expect(exact[0]!.name).toBe("point");
    expect(exact.map((e) => e.name)).toEqual(["point", "Point", "point-add", "Point3", "distance", "make"]);
    expect(api.search(ENTRIES, "POINT3")[0]!.name).toBe("Point3");
    expect(api.search(ENTRIES, "std/geometry")[0]!.module).toBe("std/geometry");
    expect(api.search(ENTRIES, "dimensions")[0]!.name).toBe("Point3");
    expect(api.search(ENTRIES, "record").some((e) => e.kind === "record")).toBe(true);
  });

  test("applies stable tie ordering and a 20-result default limit", () => {
    const { api } = loadSearch();
    const many: Entry[] = [];
    for (let i = 0; i < 30; i++) {
      many.push({
        name: `hit-${String(i).padStart(2, "0")}`,
        kind: "let",
        module: `std/m${String(i % 5)}`,
        summary: "hit",
        url: `module/std/m${i % 5}#hit-${i}`,
      });
    }
    const result = api.search(many, "hit");
    expect(result).toHaveLength(20);
    expect(result.map((e) => e.module)).toEqual([
      ...Array.from({ length: 6 }, () => "std/m0"),
      ...Array.from({ length: 6 }, () => "std/m1"),
      ...Array.from({ length: 6 }, () => "std/m2"),
      ...Array.from({ length: 2 }, () => "std/m3"),
    ]);
    expect(api.search(many, "hit", 3)).toHaveLength(3);
  });

  test("searches a large index well under 100 ms", () => {
    const { api } = loadSearch();
    const large: Entry[] = [];
    for (let i = 0; i < 5000; i++) {
      large.push({
        name: `decl-${i}`,
        kind: "let",
        module: `std/module-${i % 200}`,
        summary: i % 17 === 0 ? "needle summary" : "ordinary declaration",
        url: `module/std/module-${i % 200}#decl-${i}`,
      });
    }
    const index = api.createIndex(large);
    const started = performance.now();
    const hits = api.search(index, "needle", 20);
    const elapsed = performance.now() - started;
    expect(hits).toHaveLength(20);
    expect(elapsed).toBeLessThan(100);
  });

  test("loads the inline static index under file://", async () => {
    const inline = ENTRIES.slice(0, 2);
    const { api } = loadSearch({ MENARD_DOC_SEARCH_INDEX: inline });
    const loaded = await api.loadIndex({ url: "never-fetched.json" });
    expect(loaded).toEqual(inline);
  });

  test("resolves search entry URLs for server and static page roots", () => {
    const server = loadApp({ "data-doc-root": "/", "data-doc-suffix": "" });
    expect(server.app.resolveEntryUrl("module/std/geometry#point")).toBe("/module/std/geometry#point");
    const staticIndex = loadApp({ "data-doc-root": "", "data-doc-suffix": ".html" });
    expect(staticIndex.app.resolveEntryUrl("module/std/geometry#point")).toBe(
      "module/std/geometry.html#point",
    );
    const staticModule = loadApp({ "data-doc-root": "../../", "data-doc-suffix": ".html" });
    expect(staticModule.app.resolveEntryUrl("module/std/geometry#point")).toBe(
      "../../module/std/geometry.html#point",
    );
    expect(staticModule.app.resolveEntryUrl("")).toBe("#");
  });
});
