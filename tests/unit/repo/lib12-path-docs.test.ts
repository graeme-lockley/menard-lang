import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

const pathSource = read("stdlib/path.mnd");
const docsStdlib = read("docs/stdlib.md");
const spec = read("docs/menard-spec.md");

function section(md: string, startHeading: string): string {
  const start = md.indexOf(startHeading);
  expect(start).toBeGreaterThanOrEqual(0);
  const level = startHeading.match(/^#+/)![0].length;
  const rest = md.slice(start + startHeading.length);
  const next = rest.search(new RegExp(`\\n#{1,${level}} `));
  return md.slice(start, next >= 0 ? start + startHeading.length + next : md.length);
}

function moduleHeader(source: string): string {
  const header: string[] = [];
  for (const line of source.split("\n")) {
    if (line.startsWith(";")) header.push(line);
    else if (line.trim() === "" && header.length > 0) break;
    else if (header.length > 0) break;
  }
  return header.map((line) => line.replace(/^;\s?/, "")).join(" ");
}

const normalizeSpace = (text: string) => text.replace(/\s+/g, " ");

const liveExports = [
  ...pathSource.matchAll(/^pub\s+let\s+([^\s(]+)/gm),
].map((m) => m[1]!);

describe("LIB-12 Path documentation sync", () => {
  test("module header states POSIX-only and Windows out of scope", () => {
    const header = normalizeSpace(moduleHeader(pathSource));
    expect(header).toContain("POSIX-only");
    expect(header).toContain("Windows paths are out of scope");
  });

  test("docs/stdlib.md Path section lists every live pub let export and contract", () => {
    const pathSection = normalizeSpace(section(docsStdlib, "## Path"));

    expect(liveExports).toEqual([
      "is-absolute",
      "is-relative",
      "join",
      "dirname",
      "basename",
      "extname",
      "normalize",
      "split",
      "percent-encode",
      "percent-decode",
      "query-params",
      "with-query",
      "parse-url",
      "build-url",
    ]);
    for (const name of liveExports) expect(pathSection).toContain(`\`${name}`);

    expect(pathSection).toContain("POSIX-only");
    expect(pathSection).toContain("Windows paths are out of scope");
    expect(pathSection).toContain("`PercentPolicy`");
    expect(pathSection).toContain("`Component`");
    expect(pathSection).toContain("`FullUrl`");
    expect(pathSection).toContain("`Url`");
    expect(pathSection).toContain(
      "record Url { scheme, userinfo, host, path, query, fragment }",
    );
    expect(pathSection).toContain("Ordered `List (Str * Str)` pairs");
    expect(pathSection).toContain("`+` decodes to a space");
    expect(pathSection).toContain("malformed or truncated `%` stays literal");
    expect(pathSection).toContain("`%2F` stays `%2F`");
  });

  test("docs/menard-spec.md §2.8.3 std/path row states POSIX-only and Windows out of scope", () => {
    const stdlibSpec = section(spec, "#### 2.8.3 The standard library");
    const row = stdlibSpec.split("\n").find((line) =>
      /^\|\s*`std\/path`\s*\|/.test(line),
    );
    expect(row).toBeDefined();
    const normalized = normalizeSpace(row!);
    expect(normalized).toContain("`@stable`");
    expect(normalized).toContain("POSIX-only");
    expect(normalized).toContain("Windows paths are out of scope");
  });
});
