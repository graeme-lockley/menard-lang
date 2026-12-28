/**
 * TOOL-05 T4: documentation HTTP server (`src/doc/serve.mnd`).
 *
 * Covers allow-listed routes, GET/HEAD-only methods, traversal rejection,
 * fixed assets, 404/405 HTML, host/port validation, and the native
 * `Net.listen-host` server lifecycle on port 0.
 */
import { afterAll, describe, expect, test } from "bun:test";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const ROOT = join(import.meta.dir, "../..");
const HOST = join(ROOT, "host/src/cli/menard.ts");
const PROBE = join(ROOT, "tests/tool/doc-serve-probe.mnd");
const hasClang = Bun.which("clang") !== null;

const FILES: Record<string, string> = {
  "stdlib/base.mnd": `; Base module.
; @module std/base
; @stable

; A base function.
; @test base(1) => 1
pub let base(x: Int) -> Int = x
`,
  "src/core.mnd": `; Core module.
; @module src/core
; @stable

; A core function.
pub let core(x: Int) -> Int = x
`,
  "app.mnd": `; Project module.
; @module app
; @stable

; A project function.
pub let app(x: Int) -> Int = x
`,
  "assets/doc/style.css": "body { color: blue; }\n",
  "assets/doc/search.js": "globalThis.search = 1;\n",
  "assets/doc/app.js": "globalThis.app = 1;\n",
};

const tempDirs: string[] = [];
let base = "";
let binary: string | null = null;

function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

function fixture(): string {
  if (base) return base;
  base = tempDir("menard-doc-serve-");
  for (const [rel, content] of Object.entries(FILES)) {
    const path = join(base, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  return base;
}

function probe<T>(args: string[], timeout = 60_000): { status: number | null; stdout: string; stderr: string; json: T } {
  const r = spawnSync("bun", [HOST, "run", PROBE, "--", ...args], {
    cwd: ROOT,
    encoding: "utf-8",
    timeout,
  });
  expect(r.status, r.stderr).toBe(0);
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, json: JSON.parse(r.stdout) as T };
}

type ResponseRec = {
  status: number;
  "content-type": string;
  allow: string;
  body: string;
};

function respond(cases: [string, string][]): ResponseRec[] {
  const args = ["respond", fixture()];
  for (const [method, path] of cases) args.push(method, path);
  return probe<ResponseRec[]>(args).json;
}

function ensureBinary(): string {
  if (binary) return binary;
  const dir = tempDir("menard-doc-serve-bin-");
  const out = join(dir, "doc-serve-probe");
  const built = spawnSync(
    process.execPath,
    ["run", HOST, "run", "src/mn.mnd", "--", "build", PROBE, "-o", out, "--clean"],
    { cwd: ROOT, encoding: "utf-8", timeout: 180_000 },
  );
  expect(built.status, `${built.stdout}\n${built.stderr}`).toBe(0);
  binary = out;
  return out;
}

type Running = {
  url: string;
  child: ReturnType<typeof spawn>;
  stop: () => Promise<number | null>;
};

function startServer(exe: string, host: string, port: string, testBase = fixture()): Promise<Running> {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, ["serve", testBase, host, port], {
      cwd: ROOT,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill("SIGKILL");
      reject(new Error(`server did not print URL; stdout=${stdout} stderr=${stderr}`));
    }, 15_000);
    child.stderr!.setEncoding("utf-8");
    child.stderr!.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.stdout!.setEncoding("utf-8");
    child.stdout!.on("data", (chunk: string) => {
      stdout += chunk;
      if (settled) return;
      const newline = stdout.indexOf("\n");
      if (newline === -1) return;
      settled = true;
      clearTimeout(timer);
      const url = stdout.slice(0, newline).trim();
      const stop = () =>
        new Promise<number | null>((done) => {
          if (child.exitCode !== null) {
            done(child.exitCode);
            return;
          }
          const killer = setTimeout(() => child.kill("SIGKILL"), 2000);
          child.once("exit", (code) => {
            clearTimeout(killer);
            done(code);
          });
          child.kill("SIGTERM");
        });
      resolve({ url, child, stop });
    });
    child.once("exit", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error(`server exited early (${code}); stdout=${stdout} stderr=${stderr}`));
    });
  });
}

describe("documentation server handler", () => {
  test("index lists stdlib, src and project modules", () => {
    const [res] = respond([["GET", "/"]]);
    expect(res.status).toBe(200);
    expect(res["content-type"]).toBe("text/html; charset=utf-8");
    expect(res.body).toContain("3 modules indexed across the standard library, compiler sources and current project.");
    expect(res.body).toContain('data-module="app"');
    expect(res.body).toContain('data-module="src/core"');
    expect(res.body).toContain('data-module="std/base"');
    expect(res.body).toContain('<span class="module-root">project</span>');
    expect(res.body).toContain('<span class="module-root">src</span>');
    expect(res.body).toContain('<span class="module-root">stdlib</span>');
    expect(res.body).toContain('href="/module/std/base"');
  });

  test("serves module, source, search.json and version routes", () => {
    const [module, source, search, version] = respond([
      ["GET", "/module/std/base"],
      ["GET", "/source/std/base"],
      ["GET", "/search.json"],
      ["GET", "/version"],
    ]);
    expect(module.status).toBe(200);
    expect(module.body).toContain("std/base");
    expect(module.body).toContain('id="base"');
    expect(module.body).toContain('href="/source/std/base#L7"');
    expect(source.status).toBe(200);
    expect(source.body).toContain('<span class="line" id="L1">');
    expect(source.body).toContain('<span class="line" id="L7">');
    expect(source.body).toContain("pub let base(x: Int)");
    const entries = JSON.parse(search.body) as { name: string; kind: string; module: string; url: string }[];
    expect(entries.some((e) => e.kind === "module" && e.module === "std/base")).toBe(true);
    const fn = entries.find((e) => e.kind === "let" && e.name === "base");
    expect(fn).toBeDefined();
    expect(fn!.url).toContain("module/std/base#base");
    expect(search["content-type"]).toBe("application/json; charset=utf-8");
    expect(version.status).toBe(200);
    expect(version.body).toBe("1");
    expect(version["content-type"]).toBe("text/plain; charset=utf-8");
  });

  test("serves only fixed assets with their content types", () => {
    const [css, js, app, missing, traversal, encoded] = respond([
      ["GET", "/assets/style.css"],
      ["GET", "/assets/search.js"],
      ["GET", "/assets/app.js"],
      ["GET", "/assets/nope.js"],
      ["GET", "/assets/../style.css"],
      ["GET", "/assets/%2e%2e/style.css"],
    ]);
    expect(css.status).toBe(200);
    expect(css.body).toBe("body { color: blue; }\n");
    expect(css["content-type"]).toBe("text/css; charset=utf-8");
    expect(js.status).toBe(200);
    expect(js.body).toBe("globalThis.search = 1;\n");
    expect(js["content-type"]).toBe("application/javascript; charset=utf-8");
    expect(app.status).toBe(200);
    expect(app["content-type"]).toBe("application/javascript; charset=utf-8");
    for (const res of [missing, traversal, encoded]) {
      expect(res.status).toBe(404);
      expect(res["content-type"]).toBe("text/html; charset=utf-8");
    }
  });

  test("rejects traversal and malformed module/source paths with HTML 404", () => {
    const paths = [
      "/module/../stdlib/base",
      "/module/std/../../etc/passwd",
      "/module/%2e%2e/std/base",
      "/module/%2fstd/base",
      "/module\\std/base",
      "/module//std/base",
      "/module/std/base/",
      "/module/std/nope",
      "/source/../stdlib/base",
      "/nope",
    ];
    const results = respond(paths.map((path) => ["GET", path] as [string, string]));
    for (const res of results) {
      expect(res.status).toBe(404);
      expect(res["content-type"]).toBe("text/html; charset=utf-8");
      expect(res.body).toContain("404 — Not found");
      expect(res.body).toContain('href="/"');
    }
  });

  test("allows query strings on safe routes", () => {
    const [module, search, source] = respond([
      ["GET", "/module/std/base?tab=api"],
      ["GET", "/search.json?q=base"],
      ["GET", "/source/std/base?line=7"],
    ]);
    expect(module.status).toBe(200);
    expect(search.status).toBe(200);
    expect(source.status).toBe(200);
  });

  test("supports GET and HEAD only; other methods get 405 with Allow", () => {
    const results = respond([
      ["POST", "/"],
      ["PUT", "/module/std/base"],
      ["DELETE", "/search.json"],
      ["PATCH", "/version"],
    ]);
    for (const res of results) {
      expect(res.status).toBe(405);
      expect(res.allow).toBe("GET, HEAD");
      expect(res["content-type"]).toBe("text/html; charset=utf-8");
      expect(res.body).toContain("405 — Method not allowed");
    }
    const [headRoot, headMissing, headModule] = respond([
      ["HEAD", "/"],
      ["HEAD", "/nope"],
      ["HEAD", "/module/std/base"],
    ]);
    expect(headRoot.status).toBe(200);
    expect(headRoot.body).toBe("");
    expect(headRoot["content-type"]).toBe("text/html; charset=utf-8");
    expect(headMissing.status).toBe(404);
    expect(headMissing.body).toBe("");
    expect(headModule.status).toBe(200);
    expect(headModule.body).toBe("");
  });

  test("validates hosts: specific IPv4 or localhost, never wildcards", () => {
    const ok = (host: string) => probe<{ ok: boolean; host: string }>(["validate", host]).json;
    const bad = (host: string) => probe<{ ok: boolean; error: string }>(["validate", host]).json;
    expect(ok("127.0.0.1")).toEqual({ ok: true, host: "127.0.0.1" });
    expect(ok("localhost")).toEqual({ ok: true, host: "localhost" });
    expect(ok(" 127.0.0.2 ")).toEqual({ ok: true, host: "127.0.0.2" });
    expect(ok("192.168.1.20").ok).toBe(true);
    for (const host of ["0.0.0.0", "::", "[::]", "::1", "999.1.1.1", "127.0.0", "1.2.3.4.5", "example.com", ""]) {
      const result = bad(host);
      expect(result.ok, host).toBe(false);
      expect(result.error.length).toBeGreaterThan(0);
    }
    expect(bad("0.0.0.0").error).toContain("wildcard");
    expect(bad("::").error).toContain("wildcard");
  });

  test("validates port bounds", () => {
    const port = (text: string) => probe<{ ok: boolean }>(["port", text]).json;
    expect(port("0").ok).toBe(true);
    expect(port("8080").ok).toBe(true);
    expect(port("65535").ok).toBe(true);
    expect(port("65536").ok).toBe(false);
    expect(port("-1").ok).toBe(false);
    expect(port("abc").ok).toBe(false);
  });

  test.skipIf(!hasClang)(
    "native server binds port 0, prints its URL and serves the site",
    async () => {
      const exe = ensureBinary();
      const server = await startServer(exe, "127.0.0.1", "0");
      try {
        expect(server.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
        const port = Number(new URL(server.url).port);
        expect(port).toBeGreaterThan(0);

        const root = await fetch(server.url);
        expect(root.status).toBe(200);
        const html = await root.text();
        expect(html).toContain('data-module="app"');
        expect(html).toContain('data-module="src/core"');
        expect(html).toContain('data-module="std/base"');

        const module = await fetch(`${server.url}module/std/base`);
        expect(module.status).toBe(200);
        expect(await module.text()).toContain('id="base"');

        const css = await fetch(`${server.url}assets/style.css`);
        expect(css.status).toBe(200);
        expect(await css.text()).toBe("body { color: blue; }\n");

        const search = await fetch(`${server.url}search.json`);
        expect(search.status).toBe(200);
        const entries = (await search.json()) as { name: string; kind: string }[];
        expect(entries.some((e) => e.kind === "module")).toBe(true);

        const version = await fetch(`${server.url}version`);
        expect(version.status).toBe(200);
        expect(await version.text()).toBe("1");

        const missing = await fetch(`${server.url}nope`);
        expect(missing.status).toBe(404);
        expect(await missing.text()).toContain("404 — Not found");

        const head = await fetch(server.url, { method: "HEAD" });
        expect(head.status).toBe(200);
        expect(await head.text()).toBe("");

        const post = await fetch(server.url, { method: "POST" });
        expect(post.status).toBe(405);
        expect(post.headers.get("allow")).toBe("GET, HEAD");
      } finally {
        await server.stop();
      }
    },
    { timeout: 180_000 },
  );

  test.skipIf(!hasClang)(
    "native server rejects wildcard hosts with exit code 2",
    () => {
      const exe = ensureBinary();
      for (const host of ["0.0.0.0", "::"]) {
        const r = spawnSync(exe, ["serve", fixture(), host, "0"], {
          cwd: ROOT,
          encoding: "utf-8",
          timeout: 15_000,
        });
        expect(r.status).toBe(2);
        expect(r.stdout).toContain("wildcard");
      }
    },
    { timeout: 180_000 },
  );
});
