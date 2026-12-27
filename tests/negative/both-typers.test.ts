/**
 * One negative directory, two typers. Each `*.mnd` here is checked by the
 * host `diagnose` and by `src/mn.mnd check`. The diagnostic code and
 * message must match; a difference fails the test.
 */
import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { diagnose } from "../../host/src/interp/index.ts";
import { run } from "../../host/src/interp/pipeline.ts";
import { createLiveHost } from "../../host/src/host/index.ts";

const dir = import.meta.dir;
const root = join(dir, "..", "..");

type Diag = { code: string; message: string };

function hostDiags(path: string): Diag[] {
  const source = readFileSync(path);
  const text = new TextDecoder().decode(source);
  // A live host resolves `import` forms; without it, import lines look like
  // unbound variables and disagree with `mn check`. Pure parse fixtures stay
  // host-less so their E_PARSE_UNCLOSED codes are unchanged.
  const opts = /^\s*import\b/m.test(text)
    ? { path, host: createLiveHost({ realFs: true, argv: [] }) }
    : { path };
  return diagnose(source, opts).map((d) => ({ code: d.code, message: d.message }));
}

function menardCheck(path: string): { ok: boolean; diags: Diag[]; stderr: string } {
  const entryPath = join(root, "src/mn.mnd");
  const source = readFileSync(entryPath);
  const stderrChunks: Uint8Array[] = [];
  const host = createLiveHost({
    realFs: true,
    argv: ["check", path],
    stdout: { write: () => {} },
    stderr: { write: (b: Uint8Array) => stderrChunks.push(b) },
  });
  const r = run(source, { path: entryPath, host });
  const stderr = stderrChunks.map((b) => new TextDecoder().decode(b)).join("");
  const ok = r.ok && r.exitCode === 0;
  const out: Diag[] = [];
  for (const line of stderr.split("\n")) {
    const coded = line.match(/error\[([A-Z][A-Z0-9_]*)\]: (.*)$/);
    if (coded) {
      out.push({ code: coded[1]!, message: coded[2]! });
      continue;
    }
    const legacy = line.match(/: error: (.*) \[([A-Z][A-Z0-9_]*)\]$/);
    if (legacy) out.push({ message: legacy[1]!, code: legacy[2]! });
  }
  return { ok, diags: out, stderr };
}

function menardDiags(path: string): Diag[] {
  const result = menardCheck(path);
  if (result.ok) {
    throw new Error(`src/mn.mnd check accepted ${path}`);
  }
  if (result.diags.length === 0) {
    throw new Error(`no coded diagnostic from src/mn.mnd check of ${path}:\n${result.stderr}`);
  }
  return result.diags;
}

const programs = readdirSync(dir)
  .filter((name) => name.endsWith(".mnd"))
  .sort();

describe("host diagnose and src/mn.mnd check agree", () => {
  for (const name of programs) {
    test(name, () => {
      const path = join(dir, name);
      expect(menardDiags(path)).toEqual(hostDiags(path));
    });
  }

  test("tests/semantic/local-poly.mnd", () => {
    const path = join(root, "tests/semantic/local-poly.mnd");
    expect(hostDiags(path)).toEqual([]);
    const result = menardCheck(path);
    expect(result.ok).toBe(true);
    expect(result.diags).toEqual([]);
    expect(result.stderr).toBe("");
  });
});
