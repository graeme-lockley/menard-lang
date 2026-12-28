/**
 * TOOL-05 T8: live documentation sync for `mn doc` (AC10, AC11, AC12).
 *
 * Asserts the tooling, guide, README, AGENTS, architecture, security and
 * decisions docs describe the live command, UI, static deployment, watch
 * design, local-server boundary and readiness note; links resolve; the shared
 * scanner and static writer are the only ones; no second site generator is in
 * the tree.
 */
import { describe, expect, test } from "bun:test";
import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
} from "node:fs";
import { join, relative } from "node:path";
import { checkLinks, section } from "./harness.ts";

const root = join(import.meta.dir, "..", "..");

function read(rel: string): string {
  return readFileSync(join(root, rel), "utf8");
}

const readme = read("README.md");
const tooling = read("docs/tooling.md");
const guide = read("docs/guide.md");
const security = read("docs/security.md");
const architecture = read("docs/architecture.md");
const decisions = read("docs/decisions.md");
const agents = read("AGENTS.md");
const srcReadme = read("src/README.md");

const adrTitle =
  "`mn doc`: one Menard documentation model for server, static site and check (TOOL-05)";
const adrAnchor = "d-2026-12-28-tool-05";
const adrLink = `[2026-12-28 — ${adrTitle}](#${adrAnchor})`;

function walk(dir: string, skip: Set<string>, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, skip, out);
    else out.push(full);
  }
  return out;
}

const srcFiles = walk(join(root, "src"), new Set(["node_modules", ".git"]));

describe("documentation tooling docs", () => {
  test("tooling documents mn doc usage, flags, UI, static deployment and watch", () => {
    expect(tooling).toContain("| `mn doc` |");
    const docStart = tooling.indexOf("## `mn doc`");
    const docEnd = tooling.indexOf("\n## Standard-library stability tiers", docStart);
    expect(docStart).toBeGreaterThanOrEqual(0);
    expect(docEnd).toBeGreaterThan(docStart);
    const docSection = tooling.slice(docStart, docEnd);
    for (const token of [
      "usage: mn doc",
      "--host HOST",
      "--port PORT",
      "--static <dir>",
      "--watch",
      "--check",
      "--no-open",
      "127.0.0.1",
      "wildcard",
      "ephemeral",
      "--no-open",
      "browser",
      "module/<id>",
      "/source/<id>",
      "/search.json",
      "/version",
      "/assets/<name>",
      "GET",
      "HEAD",
      "405",
      "404",
      "HTML-escaped",
      "search-index.js",
      "module/<module>.html",
      "source/<module>.html",
      "relative links",
      "file://",
      "no build",
      "timestamp",
      "DOC-11 consumes",
      "250 ms",
      "Fs.mtime",
      "no WebSocket",
      "Task.scope",
      "make docs-check",
      "host interpreter",
    ]) {
      expect(docSection, token).toContain(token);
    }
    expect(docSection).toMatch(/There is no WebSocket/i);
  });

  test("README, guide and AGENTS link the live doc tool and layout", () => {
    for (const token of [
      "mn doc",
      "src/doc/",
      "assets/doc/",
      "mn doc --static",
      "mn doc --check",
      "mn doc --port 0 --no-open",
      "docs/tooling.md#mn-doc",
      "docs/guide.md#evaluating-and-the-repl",
    ]) {
      expect(readme, token).toContain(token);
    }

    expect(guide).toContain("tooling.md#mn-doc");
    expect(guide).toContain("security.md#documentation-server-mn-doc");
    expect(guide).toContain("module pages");
    for (const token of ["mn doc --port 0 --no-open", "mn doc --static", "mn doc --check"]) {
      expect(guide, token).toContain(token);
    }

    const build = section(agents, "## Build and test");
    const docRow = build
      .split("\n")
      .find((line) => line.includes("`mn doc --check`"))!;
    expect(docRow).toBeDefined();
    expect(docRow).not.toMatch(/Pending TOOL-05/);
    expect(docRow).toContain("docs/stdlib.md");
    expect(docRow).toContain("never serves or writes");
    expect(section(agents, "## Repo map")).toContain("assets/doc/");
  });

  test("security records loopback default, wildcard rejection, no auth/TLS, limits and allow-list", () => {
    const docSecurity = section(security, "## Documentation server (`mn doc`)")
      .replace(/\s+/g, " ");
    for (const token of [
      "127.0.0.1:8080",
      "Net.listen-host",
      "exact IPv4",
      "wildcards",
      "0.0.0.0",
      "::",
      "exit code 2",
      "no authentication or TLS",
      "purpose file server",
      "Allow-listed routes",
      "module/<id>",
      "source/<id>",
      "/assets/<name>",
      "GET",
      "HEAD",
      "405",
      "404",
      "Traversal",
      "backslash",
      "HTML-escaped",
      "Http.default-server-config",
      "Http.Limits",
      "8 KiB",
      "64 KiB",
      "100 headers",
      "8 MiB",
      "30 s",
      "128",
      "backpressure",
      "CONC-16",
      "CONC-15",
      "AC12",
      "many",
      "short connections",
      "task records",
      "wait cells",
      "scheduler timers",
      "retained heap",
      "tests/tool/doc-serve.test.ts",
      "tests/http/serve-lifetime.test.ts",
    ]) {
      expect(docSecurity, token).toContain(token);
    }
    expect(docSecurity).toContain("no authentication or TLS");
  });

  test("architecture source map and Build F row are live for src/doc/", () => {
    const sourceMap = section(architecture, "## Source map");
    const docFiles = readdirSync(join(root, "src/doc"))
      .filter((name) => name.endsWith(".mnd"))
      .sort();
    expect(docFiles).toContain("watch.mnd");
    for (const name of docFiles) {
      expect(sourceMap).toContain("`src/doc/" + name + "`");
    }
    const moduleRows = sourceMap
      .split("\n")
      .filter((line) => /^\|\s*`src\/doc\//.test(line));
    expect(moduleRows.length).toBe(docFiles.length);
    for (const row of moduleRows) {
      expect(row).not.toContain("planned");
      expect(row).not.toContain("omitted from the Modules table");
    }
    for (const name of docFiles) {
      expect(srcReadme).toContain("`doc/" + name + "`");
    }
    const buildF = section(architecture, "## Build F and planned rows");
    const docRow = buildF.split("\n").find((line) => line.includes("src/doc/"))!;
    expect(docRow).toBeDefined();
    expect(docRow).toContain("live (TOOL-05)");
    expect(docRow).toContain("assets/doc/");
    expect(buildF).not.toContain("planned, not present yet");
  });

  test("decisions records the dated ADR, Current rules, Topic index and readiness note", () => {
    expect(decisions).toContain(`<a id="${adrAnchor}" name="${adrAnchor}"></a>`);
    expect(decisions).toContain(`## 2026-12-28 — ${adrTitle}`);
    expect(decisions).toContain(`| tooling | ${adrLink} |`);
    expect(decisions).toContain(`- ${adrLink}`);

    const adrStart = decisions.indexOf(`<a id="${adrAnchor}"`);
    const adrEnd = decisions.indexOf("\n---", adrStart);
    const adr = decisions.slice(adrStart, adrEnd).replace(/\s+/g, " ");
    expect(adr).toContain("**Status:** current");
    for (const token of [
      "Menard",
      "src/doc/",
      "scan.mnd",
      "src/tools/docs.mnd",
      "src/doc/model.mnd",
      "src/doc/check.mnd",
      "Net.listen-host",
      "127.0.0.1:8080",
      "wildcard",
      "--watch",
      "250 ms",
      "Fs.mtime",
      "snapshot",
      "/version",
      "no-store",
      "WebSocket",
      "deterministic",
      "relative links",
      "no timestamp",
      "DOC-11",
      "mn doc --static",
      "only static site generator",
      "second generator",
      "AC12",
      "not claimed",
      "dependable for long-running use",
      "CONC-15",
      "CONC-16",
      "active connection",
      "task records",
      "wait cells",
      "scheduler timer",
      "retained heap",
      "tests/tool/doc-serve.test.ts",
      "tests/http/serve-lifetime.test.ts",
    ]) {
      expect(adr, token).toContain(token);
    }
  });

  test("live docs links resolve and T2 stdlib/runtime ABI rows are landed", () => {
    for (const rel of [
      "README.md",
      "AGENTS.md",
      "src/README.md",
      "docs/tooling.md",
      "docs/guide.md",
      "docs/security.md",
      "docs/architecture.md",
      "docs/decisions.md",
    ]) {
      checkLinks(join(root, rel), read(rel));
    }
    expect(read("docs/stdlib.md")).toContain("`listen-host(host, port)`");
    expect(read("docs/runtime-abi.md")).toContain("`mn_tcp_listen_host`");
  });

  test("single generator: DOC-11 consumes mn doc --static; no mdBook/Zola/Astro generator in tree", () => {
    expect(tooling).toContain("DOC-11 consumes this writer");
    expect(decisions).toContain("DOC-11");
    expect(decisions).toContain("only static site generator");
    expect(decisions).toContain("second generator");

    const staticWriters = srcFiles.filter((file) =>
      readFileSync(file, "utf8").includes("pub let write-static("),
    );
    expect(staticWriters.map((file) => relative(root, file))).toEqual([
      "src/doc/static.mnd",
    ]);
    const staticCalls = srcFiles.filter((file) =>
      readFileSync(file, "utf8").includes("write-static(") &&
      relative(root, file) !== "src/doc/static.mnd",
    );
    expect(staticCalls.map((file) => relative(root, file))).toEqual(["src/mn.mnd"]);

    const scanners = srcFiles.filter((file) =>
      readFileSync(file, "utf8").includes("pub let scan-text("),
    );
    expect(scanners.map((file) => relative(root, file))).toEqual(["src/doc/scan.mnd"]);
    expect(read("src/tools/docs.mnd")).toContain('import "../doc/scan.mnd"');
    expect(read("src/doc/model.mnd")).toContain('import "./scan.mnd"');
    expect(read("src/doc/check.mnd")).toContain('import "./scan.mnd"');

    const skip = new Set(["node_modules", ".git", ".harness"]);
    const allFiles = walk(root, skip);
    const forbiddenNames = [
      "book.toml",
      "zola.toml",
      "mkdocs.yml",
      "pnpm-lock.yaml",
      "astro.config.mjs",
      "astro.config.ts",
      "astro.config.js",
      "docusaurus.config.js",
      "docusaurus.config.ts",
    ];
    const found = allFiles
      .map((file) => relative(root, file).split("\\").join("/"))
      .filter((rel) => {
        const base = rel.split("/").pop()!;
        return forbiddenNames.includes(base) || rel === ".astro" || rel.startsWith(".astro/");
      });
    expect(found).toEqual([]);
    for (const manifest of allFiles.filter((file) =>
      /(?:^|\/)(?:package\.json|Cargo\.toml|pyproject\.toml|requirements\.txt)$/.test(
        relative(root, file).split("\\").join("/"),
      ),
    )) {
      const text = readFileSync(manifest, "utf8");
      expect(text, relative(root, manifest)).not.toMatch(/\b(?:mdbook|zola|astro)\b/i);
    }
  });

  test("docs-check runs the T8 docs sync with the repository suite", () => {
    const makefile = read("Makefile");
    const start = makefile.indexOf("docs-check:\n");
    expect(start).toBeGreaterThanOrEqual(0);
    const recipe = makefile.slice(start).split("\n").slice(1);
    const lines: string[] = [];
    for (const line of recipe) {
      if (line.startsWith("\t")) lines.push(line.slice(1));
      else break;
    }
    expect(lines.some((line) => line.includes("mn.mnd -- doc --check"))).toBe(true);
    expect(lines.some((line) => line.includes("../tests/docs"))).toBe(true);
    expect(existsSync(join(root, "tests/docs/doc-tooling.test.ts"))).toBe(true);
  });
});
