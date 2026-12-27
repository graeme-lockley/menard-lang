import { expect } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const root = join(import.meta.dir, "..", "..");

export type Fence = { lang: string; body: string };

export type RunResult = { status: number | null; stdout: string; stderr: string };

export function fences(md: string): Fence[] {
  return [...md.matchAll(/^```([^\n`]*)\n([\s\S]*?)^```$/gm)].map((m) => ({
    lang: m[1]!.trim(),
    body: m[2]!,
  }));
}

export function expectClassifiedFences(markdown: string): Fence[] {
  const blocks = fences(markdown);
  for (const block of blocks) {
    if (block.lang === "bash") continue;
    expect(["menard", "menard-fragment"]).toContain(block.lang);
    if (/\blet\s+main\b/.test(block.body)) {
      expect(block.lang).toBe("menard");
    }
  }
  return blocks;
}

export function stripFences(md: string): string {
  return md.replace(/^```[^\n`]*\n[\s\S]*?^```$/gm, "");
}

export function section(md: string, heading: string): string {
  const start = md.indexOf(heading);
  expect(start).toBeGreaterThanOrEqual(0);
  const bodyStart = start + heading.length;
  const rest = md.slice(bodyStart);
  const next = rest.search(/\n#{1,6} /);
  return md.slice(start, next >= 0 ? bodyStart + next : md.length);
}

export function headingSlugs(md: string): string[] {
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

export function explicitAnchors(md: string): string[] {
  return [...md.matchAll(/<a\b[^>]*\b(?:id|name)="([^"]+)"/g)].map((m) => m[1]!);
}

export function markdownLinks(md: string): string[] {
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

export function runCheck(source: string): RunResult {
  return withTempSource(source, (file) => {
    const r = spawnSync(
      process.execPath,
      ["run", "host/src/cli/menard.ts", "check", file],
      { cwd: root, encoding: "utf8", timeout: 30_000 },
    );
    return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
  });
}

export function runMain(source: string): RunResult {
  return withTempSource(source, (file) => {
    const r = spawnSync(
      process.execPath,
      ["run", "host/src/cli/menard.ts", "run", file],
      { cwd: root, encoding: "utf8", timeout: 30_000 },
    );
    return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
  });
}

export function expectCompiles(source: string): void {
  const r = runCheck(source);
  expect(r.status).toBe(0);
  expect(r.stdout).toBe("");
  expect(r.stderr).toBe("");
}

export function expectMainOutput(source: string, expected: string): void {
  const r = runMain(source);
  expect(r.status).toBe(0);
  expect(r.stderr).not.toContain("panic");
  expect(r.stdout).toBe(expected);
}

export function checkLinks(file: string, text: string): void {
  for (const raw of markdownLinks(text)) {
    const target = raw.split(/\s+/)[0]!;
    if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("//")) continue;
    const hash = target.indexOf("#");
    const pathPart = hash >= 0 ? target.slice(0, hash) : target;
    const anchor = hash >= 0 ? decodeURIComponent(target.slice(hash + 1)) : "";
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
