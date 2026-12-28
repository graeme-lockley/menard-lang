/**
 * TOOL-05 T4: HTML rendering for `mn doc` (`src/doc/render.mnd`).
 *
 * Checks escaping, doctests, cross-links, source anchors and the URL shapes
 * used by the live server and the static writer.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const ROOT = join(import.meta.dir, "../..");
const HOST = join(ROOT, "host/src/cli/menard.ts");
const PROBE = join(ROOT, "tests/tool/doc-render-probe.mnd");

const FILES: Record<string, string> = {
  "stdlib/beta.mnd": `; Beta module.
; @module std/beta
; @stable

; A beta point.
pub record Beta {
  value: Int
}
`,
  "stdlib/alpha.mnd": `; Alpha <module> & "quoted" 'single'.
; @module std/alpha
; @stable
import std/beta

; Alpha <b> & "special" 'text'.
; @test alpha(1) => 2 & 1 < 2
pub let alpha(x: Int) -> Int = x + 1

; Uses <Beta> & "quoted" 'text'.
pub let use-beta(b: Beta) -> Int = b.value

; A record with <tag> summary.
pub record AlphaRecord {
  label: Str
}
`,
};

let base = "";
const pages = new Map<string, string>();

beforeAll(() => {
  base = mkdtempSync(join(tmpdir(), "menard-doc-render-"));
  for (const [rel, content] of Object.entries(FILES)) {
    const path = join(base, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
});

afterAll(() => {
  if (base) rmSync(base, { recursive: true, force: true });
});

function render(links: string, page: string, id = ""): string {
  const key = `${links}:${page}:${id}`;
  const cached = pages.get(key);
  if (cached !== undefined) return cached;
  const r = spawnSync(
    "bun",
    [HOST, "run", PROBE, "--", base, links, page, id],
    { cwd: ROOT, encoding: "utf-8", timeout: 60_000 },
  );
  expect(r.status, r.stderr).toBe(0);
  pages.set(key, r.stdout);
  return r.stdout;
}

describe("documentation renderer", () => {
  test("server module page escapes text, renders doctests and xrefs", () => {
    const html = render("server", "module", "std/alpha");
    expect(html).toContain("<!doctype html>");
    expect(html).toContain('href="/assets/style.css"');
    expect(html).toContain('data-search-url="/search.json"');
    expect(html).toContain('data-doc-root="/"');
    expect(html).toContain('data-doc-suffix=""');
    expect(html).not.toContain("search-index.js");
    expect(html).toContain("Alpha &lt;b&gt; &amp; &quot;special&quot; &#39;text&#39;.");
    expect(html).toContain("Uses &lt;Beta&gt; &amp; &quot;quoted&quot; &#39;text&#39;.");
    expect(html).toContain(
      '<pre class="doctest"><code>@test alpha(1) =&gt; 2 &amp; 1 &lt; 2</code></pre>',
    );
    expect(html).toContain('<a class="xref" href="/module/std/beta#Beta">Beta</a>');
    expect(html).toContain('href="/source/std/alpha#L8"');
    expect(html).not.toContain("<b>");
    expect(html).not.toContain("<script>alert");
  });

  test("static module page uses page-relative .html links and search-index", () => {
    const html = render("static-module", "module", "std/alpha");
    expect(html).toContain('href="../../assets/style.css"');
    expect(html).toContain('src="../../search-index.js"');
    expect(html).toContain('data-search-url="../../search.json"');
    expect(html).toContain('data-doc-root="../../"');
    expect(html).toContain('data-doc-suffix=".html"');
    expect(html).toContain('href="../../index.html"');
    expect(html).toContain('href="../../module/std/beta.html#Beta"');
    expect(html).toContain('href="../../source/std/alpha.html#L8"');
    expect(html).not.toContain('href="/module/');
    expect(html).not.toContain("https://");
  });

  test("static index links modules and assets without a root prefix", () => {
    const html = render("static-index", "index");
    expect(html).toContain('href="assets/style.css"');
    expect(html).toContain('src="search-index.js"');
    expect(html).toContain('data-search-url="search.json"');
    expect(html).toContain('data-doc-root=""');
    expect(html).toContain('href="index.html"');
    expect(html).toContain('href="module/std/alpha.html"');
    expect(html).toContain('data-module="std/alpha"');
    expect(html).toContain("Alpha &lt;module&gt; &amp; &quot;quoted&quot; &#39;single&#39;.");
    expect(html).toContain('<span class="module-root">stdlib</span>');
    expect(html).not.toContain('href="/');
  });

  test("source page renders line anchors and escaped source", () => {
    const html = render("server", "source", "std/alpha");
    expect(html).toContain('<span class="line" id="L1">');
    expect(html).toContain('<a class="line-no" href="#L8">8</a>');
    expect(html).toContain("Alpha &lt;module&gt; &amp; &quot;quoted&quot;");
    expect(html).toContain('href="/module/std/alpha"');
    expect(html).toContain('<a class="line-no" href="#L1">1</a>');
    expect(html).toContain('href="/"');
    const staticHtml = render("static-source", "source", "std/alpha");
    expect(staticHtml).toContain('href="../../module/std/alpha.html"');
    expect(staticHtml).toContain('href="../../index.html"');
    expect(staticHtml).toContain("../../assets/style.css");
    expect(staticHtml).toContain('data-doc-root="../../"');
    expect(staticHtml).toContain('<span class="line" id="L1">');
  });

  test("watch snapshots expose version polling attributes", () => {
    const watch = render("server-watch", "index");
    expect(watch).toContain('data-version="7"');
    expect(watch).toContain('data-version-url="/version"');
    const plain = render("server", "index");
    expect(plain).not.toContain("data-version");
  });

  test("404 and method message pages are escaped HTML", () => {
    const missing = render("server", "notfound");
    expect(missing).toContain("404 — Not found");
    expect(missing).toContain('href="/"');
    expect(missing).toContain("That documentation page does not exist.");
    const message = render("static-module", "message");
    expect(message).toContain("405 — Method &lt;not&gt; allowed");
    expect(message).toContain("Only GET &amp; HEAD.");
    expect(message).toContain('href="../../index.html"');
  });
});
