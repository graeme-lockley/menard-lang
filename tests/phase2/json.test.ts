/**
 * LIB-05: std/json encode/decode — interpreter corpus agreement and every
 * finite LANG-02 float-text vector through encode/decode.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHost, createLiveHost } from "../../host/src/host/index.ts";
import { run } from "../../host/src/interp/pipeline.ts";

const ROOT = join(import.meta.dir, "../..");
const VECTORS = join(ROOT, "tests/vectors/float-text.jsonl");

type Row = { name: string; bits: string; text: string };

function loadVectors(): Row[] {
  return readFileSync(VECTORS, "utf8")
    .trim()
    .split("\n")
    .filter((l) => l.length > 0)
    .map((l) => JSON.parse(l) as Row);
}

function bitsToNumber(hex: string): number {
  const u = BigInt("0x" + hex.padStart(16, "0"));
  const buf = Buffer.allocUnsafe(8);
  buf.writeBigUInt64LE(u);
  return buf.readDoubleLE(0);
}

function quote(s: string): string {
  return JSON.stringify(s);
}

describe("std/json corpus and float vectors (LIB-05)", () => {
  test("interpreter runs tests/corpus/json.mnd and prints ok with exit 0", () => {
    const path = join(ROOT, "tests/corpus/json.mnd");
    const stdout: Uint8Array[] = [];
    const stderr: Uint8Array[] = [];
    const host = createLiveHost({
      realFs: true,
      argv: [],
      stdout: { write: (b) => stdout.push(b) },
      stderr: { write: (b) => stderr.push(b) },
    });
    const r = run(readFileSync(path), { path, host });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const out = stdout.map((b) => new TextDecoder().decode(b)).join("");
    const err = stderr.map((b) => new TextDecoder().decode(b)).join("");
    expect(out).toBe("ok\n");
    expect(err).toBe("");
    expect(r.exitCode ?? (r.value.tag === "int" ? Number(BigInt.asUintN(8, r.value.value)) : -1)).toBe(0);
  });

  test("every finite float-text vector encodes to its exact text and decodes to the same bits", () => {
    const rows = loadVectors().filter((row) => Number.isFinite(bitsToNumber(row.bits)));
    expect(rows.length).toBe(20);
    const checks = rows.map((row) => {
      const lit = row.text;
      const text = quote(row.text);
      return `(enc(Json.JsonFloat(${lit}), ${text}) && dec(${lit}, ${text}))`;
    });
    const helpers = [
      "let enc(v: Json.Json, want: Str) -> Bool =",
      "  match (Json.encode(v))",
      "    | Ok(s) -> s == want",
      "    | Err(_) -> false",
      "let dec(want: Float, text: Str) -> Bool =",
      "  match (Json.decode(text))",
      "    | Ok(Json.JsonFloat(f)) -> Float.to-str(f) == text && f == want",
      "    | _ -> false",
    ].join("\n");
    const source = `import std/float as Float\nimport std/json as Json\n${helpers}\n${checks.join(" && ")}`;
    const r = run(source, { path: "json-float-vectors.test.mnd", host: createHost() });
    if (!r.ok) {
      const detail = r.kind === "diagnostics" ? JSON.stringify(r.diagnostics) : r.message;
      throw new Error(`interpreter failed: ${detail}`);
    }
    expect(r.value).toEqual({ tag: "bool", value: true });
  });

  test("encode returns Err(UnsupportedFloat) for the three non-finite vectors", () => {
    const rows = loadVectors().filter((row) => !Number.isFinite(bitsToNumber(row.bits)));
    expect(rows.map((row) => row.name).sort()).toEqual(["-inf", "inf", "nan"]);
    const checks = rows.map((row) => {
      const lit = row.text;
      return `(reject(Json.JsonFloat(${lit})) && reject-pretty(Json.JsonFloat(${lit})))`;
    });
    const helpers = [
      "let reject(v: Json.Json) -> Bool =",
      "  match (Json.encode(v))",
      "    | Err(Json.UnsupportedFloat) -> true",
      "    | _ -> false",
      "let reject-pretty(v: Json.Json) -> Bool =",
      "  match (Json.encode-pretty(v))",
      "    | Err(Json.UnsupportedFloat) -> true",
      "    | _ -> false",
    ].join("\n");
    const source = `import std/json as Json\n${helpers}\n${checks.join(" && ")}`;
    const r = run(source, { path: "json-non-finite.test.mnd", host: createHost() });
    if (!r.ok) {
      const detail = r.kind === "diagnostics" ? JSON.stringify(r.diagnostics) : r.message;
      throw new Error(`interpreter failed: ${detail}`);
    }
    expect(r.value).toEqual({ tag: "bool", value: true });
  });
});
