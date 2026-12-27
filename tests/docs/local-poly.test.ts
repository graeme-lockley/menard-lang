import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { diagnose, run } from "../../host/src/interp/index.ts";

const root = join(import.meta.dir, "..", "..");
const spec = readFileSync(join(root, "docs/menard-spec.md"), "utf8");
const guide = readFileSync(join(root, "docs/guide.md"), "utf8");
const syntax = readFileSync(join(root, "docs/syntax.md"), "utf8");
const decisions = readFileSync(join(root, "docs/decisions.md"), "utf8");

const flat = (s: string) => s.replace(/\s+/g, " ");

function section(md: string, heading: string): string {
  const start = md.indexOf(heading);
  expect(start).toBeGreaterThanOrEqual(0);
  const bodyStart = start + heading.length;
  const rest = md.slice(bodyStart);
  const next = rest.search(/\n#{1,6} /);
  return md.slice(start, next >= 0 ? bodyStart + next : md.length);
}

function datedEntry(md: string, heading: string): string {
  const start = md.indexOf(heading);
  expect(start).toBeGreaterThanOrEqual(0);
  const bodyStart = start + heading.length;
  const rest = md.slice(bodyStart);
  const next = rest.search(/\n(?:<a id=|## \d{4}-\d{2}-\d{2} )/);
  return md.slice(start, next >= 0 ? bodyStart + next : md.length);
}

describe("LANG-11 docs", () => {
  test("spec §2.3 rule and value restriction", () => {
    const types = section(spec, "### 2.3 Types");
    expect(flat(types)).toContain(
      "top-level and explicit-parameter local functions generalize; ordinary local lets do not",
    );
    expect(flat(types)).toContain("value restriction");
    expect(flat(types)).toContain("ref([])");
    expect(flat(types)).toContain("syntactic values");
    expect(flat(types)).toContain("no implicit let-generalization");
  });

  test("decisions records explicit scope and deferred implicit generalization", () => {
    expect(decisions).toContain("#d-2026-12-29-lang-11");
    expect(decisions).toContain(
      "## 2026-12-29 — Local explicit-parameter functions generalize; ordinary local lets do not (LANG-11)",
    );
    const entry = datedEntry(
      decisions,
      "## 2026-12-29 — Local explicit-parameter functions generalize; ordinary local lets do not (LANG-11)",
    );
    expect(flat(entry)).toContain("explicit");
    expect(flat(entry)).toContain("value restriction");
    expect(flat(entry)).toContain("deferred");
    expect(flat(entry)).toContain("Implicit let-generalization");
    expect(flat(entry)).toContain("ref([])");
    // Navigation layer: LANG-11 stays in the types topic index while the single
    // Current rules row points at the newest types decision.
    expect(decisions).toMatch(
      /^- \[2026-12-29 — Local explicit-parameter functions generalize; ordinary local lets do not \(LANG-11\)\]\(#d-2026-12-29-lang-11\)$/m,
    );
    expect(decisions).toMatch(/\| types \| \[[^\]]+\]\(#d-[^)]+\) \|/);
  });

  test("guide and syntax exact sentence", () => {
    const poly = section(guide, "### Polymorphism");
    expect(flat(poly)).toContain(
      "top-level and explicit-parameter local functions generalize; ordinary local lets do not",
    );
    const syntaxSec = section(syntax, "### 2.1 Function declarations and function values");
    expect(flat(syntaxSec)).toContain(
      "top-level and explicit-parameter local functions generalize; ordinary local lets do not",
    );
  });

  test("spec sections stop claiming no local polymorphism", () => {
    const exec = section(spec, "## 0. Executive summary");
    expect(exec).toContain(
      "top-level and explicit-parameter local functions generalize; ordinary local lets do not",
    );
    const inst = section(spec, "#### 2.8.4 Instantiation and the derive engine");
    expect(inst).toContain("no implicit generalization step");
    expect(inst).not.toContain("needing no generalization step");
    const typer = section(spec, "### 3.3 Typer");
    expect(typer).toContain("explicit-parameter local functions generalize");
    expect(typer).toContain("value restriction");
    expect(typer).not.toContain("**no value\n  restriction problem**");
  });

  test("doc example matches live checker", () => {
    expect(flat(guide)).toContain(
      "A local function written `let id[a](x: a) -> a = x` instantiates afresh at each use",
    );
    const poly = section(guide, "### Polymorphism");
    const fragment = [...poly.matchAll(/^```([^\n`]*)\n([\s\S]*?)^```$/gm)]
      .map((m) => ({ lang: m[1]!.trim(), body: m[2]! }))
      .find((f) => f.lang === "menard-fragment");
    expect(fragment).toBeDefined();
    expect(diagnose(fragment!.body)).toEqual([]);
    expect(checkJson(fragment!.body).diagnostics).toEqual([]);

    const src = `let main() -> Int {
  let id[a](x: a) -> a = x
  let n = id(1)
  let s = id("s")
  if (n == 1 && s == "s") -> 0 | 1
}
main()`;
    expect(diagnose(src)).toEqual([]);
    expect(checkJson(src).diagnostics).toEqual([]);
    const r = run(src);
    expect(r.ok).toBe(true);
    if (r.ok && r.value.tag === "int") expect(r.value.value).toBe(0n);

    const refSrc = `let main() -> Unit {
  let r = ref([])
  set!(r, [1])
  set!(r, ["s"])
}
main()`;
    const refDiags = diagnose(refSrc);
    expect(refDiags.length).toBeGreaterThan(0);
    expect(refDiags[0]!.code).toBe("E_TYPE_MISMATCH");
    expect(checkJson(refSrc).diagnostics[0]!.code).toBe("E_TYPE_MISMATCH");
  });
});

function checkJson(source: string): { diagnostics: { code: string; message: string }[] } {
  const root = join(import.meta.dir, "..", "..");
  const dir = mkdtempSync(join(tmpdir(), "menard-local-poly-"));
  const file = join(dir, "snippet.mnd");
  try {
    writeFileSync(file, source);
    const r = spawnSync(
      process.execPath,
      ["run", "host/src/cli/menard.ts", "check", "--json", file],
      { cwd: root, encoding: "utf8", timeout: 30_000 },
    );
    expect(r.stderr ?? "").toBe("");
    expect(r.stdout ?? "").not.toBe("");
    return JSON.parse(r.stdout!) as { diagnostics: { code: string; message: string }[] };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
