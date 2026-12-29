import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { run as runProgram } from "../../host/src/interp/index.ts";
import { diagnose, run as runPipeline } from "../../host/src/interp/pipeline.ts";
import { createLiveHost } from "../../host/src/host/index.ts";

const fixture = join(import.meta.dir, "lambda-inference.mnd");
const ROOT = join(import.meta.dir, "..", "..");
const ENTRY = join(ROOT, "src", "mn.mnd");

function runFixture() {
  const source = new Uint8Array(readFileSync(fixture));
  const out: Uint8Array[] = [];
  const err: Uint8Array[] = [];
  const host = createLiveHost({
    realFs: true,
    argv: [],
    stdout: { write: (b: Uint8Array) => out.push(b) },
    stderr: { write: (b: Uint8Array) => err.push(b) },
  });
  const r = runProgram(source, { path: fixture, host });
  const stdout = out.map((b) => new TextDecoder().decode(b)).join("");
  const stderr = err.map((b) => new TextDecoder().decode(b)).join("");
  return { r, stdout, stderr };
}

function menardCheck(path: string) {
  const entrySource = readFileSync(ENTRY);
  const out: Uint8Array[] = [];
  const err: Uint8Array[] = [];
  const host = createLiveHost({
    realFs: true,
    argv: ["check", path],
    stdout: { write: (b: Uint8Array) => out.push(b) },
    stderr: { write: (b: Uint8Array) => err.push(b) },
  });
  const r = runPipeline(entrySource, { path: ENTRY, host });
  const stdout = out.map((b) => new TextDecoder().decode(b)).join("");
  const stderr = err.map((b) => new TextDecoder().decode(b)).join("");
  return { r, stdout, stderr };
}

type ParsedDiag = {
  code: string;
  message: string;
  help: string;
  line: number;
  column: number;
};

function parseMenardDiagnostics(stderr: string): ParsedDiag[] {
  const out: ParsedDiag[] = [];
  const lines = stderr.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i]!.match(/:(\d+):(\d+): error\[([A-Z0-9_]+)\]: (.*)$/);
    if (!m) continue;
    let help = "";
    for (let j = i + 1; j < lines.length; j++) {
      if (/^.+:\d+:\d+: error\[/.test(lines[j]!)) break;
      const hm = lines[j]!.match(/^help: (.*)$/);
      if (hm) {
        help = hm[1]!;
        break;
      }
    }
    out.push({
      code: m[3]!,
      message: m[4]!,
      help,
      line: Number(m[1]),
      column: Number(m[2]),
    });
  }
  return out;
}

function lineColumn(source: string, offset: number) {
  const before = source.slice(0, offset);
  const lines = before.split("\n");
  return { line: lines.length, column: lines[lines.length - 1]!.length + 1 };
}

describe("LANG-05 lambda inference semantics", () => {
  test("host interpreter runs every positive form", () => {
    const { r, stdout, stderr } = runFixture();
    expect(stderr).toBe("");
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(0n);
    expect(stdout).toBe("ok\n");
  });

  test("src/mn.mnd check accepts the positive fixture", () => {
    const { r, stdout, stderr } = menardCheck(fixture);
    expect(stderr).toBe("");
    expect(stdout).toBe("");
    expect(r.ok && r.exitCode === 0).toBe(true);
  });

  test("both typers agree on ambiguous snippets, help and parameter span", () => {
    const dir = mkdtempSync(join(tmpdir(), "menard-lang05-"));
    try {
      const cases = [
        {
          name: "field.mnd",
          src: "let f = fn (u) = u.name\n",
          start: 12,
          end: 13,
          line: 1,
          column: 13,
          nameParam: "u",
        },
        {
          name: "tuple.mnd",
          src: "let f = fn (p) = p.1\n",
          start: 12,
          end: 13,
          line: 1,
          column: 13,
          nameParam: "p",
        },
        {
          name: "chained.mnd",
          src: "let f = fn (u) = u.address.city\n",
          start: 12,
          end: 13,
          line: 1,
          column: 13,
          nameParam: "u",
        },
        {
          name: "empty.mnd",
          src: "import std/list as List\n\nlet xs = List.map(fn (u) = u.name, [])\n",
          start: 47,
          end: 48,
          line: 3,
          column: 23,
          nameParam: "u",
        },
      ];
      for (const c of cases) {
        const path = join(dir, c.name);
        writeFileSync(path, c.src);
        const host = createLiveHost({ realFs: true, argv: [] });
        const hd = diagnose(new TextEncoder().encode(c.src), { path, host });
        expect(hd.length, c.name).toBe(1);
        expect(hd[0]!.code, c.name).toBe("E_TYPE_AMBIGUOUS_LAMBDA");
        expect(hd[0]!.message, c.name).toBe(
          `lambda parameter ${c.nameParam} has no known type`,
        );
        const hostHelp = hd[0]!.help ?? "";
        expect(hostHelp, c.name).toBe(
          `annotate parameter ${c.nameParam} with its record or product type`,
        );
        expect(hd[0]!.span, c.name).toEqual({ start: c.start, end: c.end });
        const lc = lineColumn(c.src, hd[0]!.span.start);
        expect(lc, c.name).toEqual({ line: c.line, column: c.column });

        const menard = menardCheck(path);
        const md = parseMenardDiagnostics(menard.stderr);
        expect(md.length, c.name).toBe(1);
        expect(md[0]!.code, c.name).toBe(hd[0]!.code);
        expect(md[0]!.message, c.name).toBe(hd[0]!.message);
        expect(md[0]!.help, c.name).toBe(hostHelp);
        expect({ line: md[0]!.line, column: md[0]!.column }, c.name).toEqual(lc);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
