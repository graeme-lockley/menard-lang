import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { checkLinks } from "../../docs/harness.ts";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const readme = read("README.md");
const readmePath = join(root, "README.md");
const mn = read("src/mn.mnd");
const version = read("VERSION").trim();

function section(md: string, heading: string): string {
  const start = md.indexOf(heading);
  expect(start).toBeGreaterThanOrEqual(0);
  const level = heading.match(/^#+/)![0].length;
  const rest = md.slice(start + heading.length);
  const next = rest.search(new RegExp(`\\n#{1,${level}} `));
  return md.slice(start, next >= 0 ? start + heading.length + next : md.length);
}

function tableRows(body: string): string[] {
  return body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("|"))
    .filter((line) => !/^\|\s*-+/.test(line))
    .slice(1);
}

function firstCell(row: string): string {
  const cells = row.split("|").slice(1, -1);
  expect(cells.length).toBeGreaterThan(0);
  return cells[0]!.trim();
}

function pathOf(cell: string): string {
  const link = cell.match(/^\[([^\]]+)\]\([^)]*\)$/);
  return (link ? link[1]! : cell).replace(/`/g, "").trim();
}

function commandOf(cell: string): string {
  const raw = cell.replace(/`/g, "").trim();
  const parts = raw.split(/\s+/);
  expect(parts[0]).toBe("mn");
  expect(parts.length).toBe(2);
  return parts[1]!;
}

describe("README synchronization (DOC-07)", () => {
  test("README states status, version, licence and platforms", () => {
    const status = section(readme, "## Status");
    expect(status).toMatch(/alpha/i);
    expect(status).toContain("@stable");
    expect(status).toContain("@experimental");
    expect(status).toContain("std/net");
    expect(status).toContain("std/http");
    expect(status).toContain("std/rest");

    const stated = status.match(/\bversion\b[^`\n]*`(\d+\.\d+\.\d+)`/i);
    expect(stated).not.toBeNull();
    expect(stated![1]).toBe(version);
    expect(status).toContain("0.6.0");

    expect(status).toContain("MIT");
    expect(status).toMatch(/\[[^\]]*MIT Licence[^\]]*\]\(LICENSE\)/);

    expect(status).toContain("macOS arm64");
    expect(status).toContain("Linux x86_64");
    expect(status).toMatch(/Windows\s+(is\s+)?unsupported/i);
    expect(status).toContain("OpenSSL");
    expect(status).toMatch(/TLS/);
    expect(status).toContain("std/net");
    expect(status).toContain("std/http");
  });

  test("README command table lists only commands the live CLI supports", () => {
    const knownMode = mn.match(/let known-mode\(s: Str\) -> Bool =([\s\S]*?)\n\n/);
    expect(knownMode).not.toBeNull();
    const liveModes = new Set(
      [...knownMode![1]!.matchAll(/"([^"]+)"/g)].map((m) => m[1]!),
    );
    expect(liveModes.size).toBeGreaterThan(0);

    const help = mn.match(/let print-commands-help\(\) -> Unit \{([\s\S]*?)\n\}/);
    expect(help).not.toBeNull();
    const liveFlags = new Set(
      [...help![1]!.matchAll(/write-line\(stdout, "  (--[a-z0-9-]+)/g)].map(
        (m) => m[1]!,
      ),
    );
    expect(liveFlags.size).toBeGreaterThan(0);

    const commands = tableRows(section(readme, "## Commands")).map((row) =>
      commandOf(firstCell(row)),
    );
    const listed = new Set(commands);
    expect(listed.size).toBe(commands.length);

    for (const command of listed) {
      if (command.startsWith("--")) {
        expect(liveFlags.has(command)).toBe(true);
      } else {
        expect(liveModes.has(command)).toBe(true);
      }
    }

    for (const required of [
      "fmt",
      "doc",
      "eval",
      "repl",
      "--version",
      "--print-toolchain",
      "--help",
    ]) {
      expect(listed.has(required)).toBe(true);
    }

    expect(listed.has("deps")).toBe(liveModes.has("deps"));
    expect(listed.has("lsp")).toBe(liveModes.has("lsp"));
  });

  test("Why Menard states the differentiators and links the four maps", () => {
    const why = section(readme, "## Why Menard");
    expect(why).toMatch(/determinis/i);
    expect(why).toMatch(/self-host/i);
    expect(why).toMatch(/\bnative\b/i);
    expect(why).toMatch(/doctest/i);
    expect(why).toContain("`defer`");
    expect(why).toMatch(/LIFO/);
    expect(why).toMatch(/typed actors/i);

    for (const map of [
      "docs/reference.md",
      "docs/guide.md",
      "docs/menard-spec.md",
      "docs/architecture.md",
    ]) {
      expect(why).toContain(`(${map})`);
    }
    checkLinks(readmePath, readme);
  });

  test("README layout table matches the live tree", () => {
    const rows = tableRows(section(readme, "## Layout")).map((row) =>
      pathOf(firstCell(row)),
    );
    const listed = new Set(rows);

    for (const required of [
      "src/",
      "stdlib/",
      "runtime/",
      "host/",
      "tests/",
      "docs/",
      "examples/",
      "src/doc/",
      "src/repl/",
    ]) {
      expect(listed.has(required)).toBe(true);
    }

    for (const path of listed) {
      expect(existsSync(join(root, path))).toBe(true);
    }

    expect(listed.has("editors/")).toBe(existsSync(join(root, "editors")));
    expect(listed.has("project.mnd")).toBe(existsSync(join(root, "project.mnd")));
  });

  test("README has no local paths, machine-specific steps or stale line counts", () => {
    expect(readme).not.toMatch(/\/Users\//);
    expect(readme).not.toMatch(/\/home\//);
    expect(readme).not.toMatch(/\/opt\//);
    expect(readme).not.toMatch(/\b[A-Za-z]:\\/);
    expect(readme).not.toMatch(/Homebrew/i);
    expect(readme).not.toMatch(/brew install/i);
    expect(readme).not.toMatch(/developed against/i);
    expect(readme).not.toMatch(/\b\d+\s+lines?\b/i);
  });
});
