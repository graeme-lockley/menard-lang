import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

const jsonSource = read("stdlib/json.mnd");
const reportSource = read("src/diag/report.mnd");
const example = read("examples/http-user-manager.mnd");

function checkJson(rel: string): { status: number | null; stdout: string; stderr: string } {
  const r = spawnSync(
    process.execPath,
    ["run", "host/src/cli/menard.ts", "check", "--json", rel],
    { cwd: root, encoding: "utf8", timeout: 30_000 },
  );
  return { status: r.status, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

describe("LIB-05 API and live call sites", () => {
  test("stdlib/json.mnd decodes numbers through Int.from-str and ??, not the removed parser or a defaulting fallback", () => {
    expect(jsonSource).toContain("Int.from-str");
    expect(jsonSource).toContain("??");
    expect(jsonSource).not.toContain("Int" + "." + "parse");
    expect(jsonSource).not.toMatch(/(^|[^?])\? 0\b/m);
    expect(jsonSource).not.toContain("encode-unsafe");
  });

  test("stdlib/json.mnd keeps key sorting and reversing local (no std/list import)", () => {
    expect(jsonSource).not.toMatch(/^import std\/list\b/m);
    expect(jsonSource).toContain("sort-keys(Map.keys(m))");
    expect(jsonSource).toContain("reverse-items(");
  });

  test("encode and encode-pretty return Result Str JsonError", () => {
    expect(jsonSource).toMatch(/pub let encode\(v: Json\) -> Result Str JsonError/);
    expect(jsonSource).toMatch(/pub let encode-pretty\(v: Json\) -> Result Str JsonError/);
    expect(jsonSource).toMatch(/pub let decode\(s: Str\) -> Result Json JsonError/);
    expect(jsonSource).toMatch(/pub let error-message\(e: JsonError\) -> Str/);
  });

  test("src/diag/report.mnd matches Json.encode and checks clean under host --json", () => {
    expect(reportSource).toContain("match (Json.encode(doc))");
    expect(reportSource).toContain("| Err(_) -> write(stdout,");
    const r = checkJson("src/diag/report.mnd");
    expect(r.status).toBe(0);
    expect(r.stderr).toBe("");
    expect(JSON.parse(r.stdout)).toEqual({ version: 1, diagnostics: [] });
  });

  test("stdlib/rest.mnd checks clean under host --json", () => {
    const r = checkJson("stdlib/rest.mnd");
    expect(r.status).toBe(0);
    expect(r.stderr).toBe("");
    expect(JSON.parse(r.stdout)).toEqual({ version: 1, diagnostics: [] });
  });

  test("examples/http-user-manager.mnd matches on every Json.encode call site", () => {
    expect(example.match(/match \(Json\.encode\(/g)?.length ?? 0).toBe(3);
    expect(example.match(/\| Err\(_\) -> Rest\.bad-request\("unencodable json"\)/g)?.length ?? 0).toBe(3);
    expect(example).not.toMatch(/Rest\.(?:ok|created)-json\(Json\.encode/);
  });
});
