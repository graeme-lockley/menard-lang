import { expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..");
const spec = readFileSync(join(root, "docs/menard-spec.md"), "utf8");
const decisions = readFileSync(join(root, "docs/decisions.md"), "utf8");

function section(md: string, heading: string): string {
  const start = md.indexOf(heading);
  expect(start).toBeGreaterThanOrEqual(0);
  const level = heading.match(/^#+/)![0].length;
  const rest = md.slice(start + heading.length);
  const next = rest.search(new RegExp(`\\n#{1,${level}} `));
  return md.slice(start, next >= 0 ? start + heading.length + next : md.length);
}

test("spec §7 and decisions.md sizing tables are replaced with measured numbers", () => {
  const sizingStart = spec.indexOf("## 7. Sizing");
  const sizingEnd = spec.indexOf("## 8. Definition of done", sizingStart);
  expect(sizingStart).toBeGreaterThanOrEqual(0);
  expect(sizingEnd).toBeGreaterThan(sizingStart);
  const sizing = spec.slice(sizingStart, sizingEnd);
  expect(sizing).toContain("`41a500a`");
  expect(sizing).toContain("2026-10-24");
  expect(sizing).toContain("wc -l");
  expect(sizing).not.toContain("Lines (approx.)");
  expect(sizing).not.toContain("Roughly **7,020");

  const rows: [string, string, string][] = [
    [
      "Menard compiler",
      "22,336",
      "find src -type f -name '*.mnd' ! -name '*.test.mnd' -print0 | xargs -0 wc -l",
    ],
    [
      "Menard standard library",
      "4,113",
      "find stdlib -type f -name '*.mnd' -print0 | xargs -0 wc -l",
    ],
    [
      "C runtime",
      "6,197",
      "find runtime -type f \\( -name '*.c' -o -name '*.h' \\) -print0 | xargs -0 wc -l",
    ],
    [
      "TypeScript host",
      "12,623",
      "find host/src -type f -name '*.ts' -print0 | xargs -0 wc -l",
    ],
    [
      "TypeScript tests",
      "5,987",
      "find tests -type f -name '*.test.ts' -print0 | xargs -0 wc -l",
    ],
    ["Documentation", "9,222", "wc -l docs/*.md"],
  ];
  for (const [component, lines, command] of rows) {
    expect(sizing).toContain(`| ${component} |`);
    expect(sizing).toContain(`| ${lines} |`);
    expect(sizing).toContain(command);
  }
  expect(sizing).toContain("45,269 lines");

  const runtime = section(spec, "## 4. The runtime");
  expect(runtime).toContain("6,197 lines");
  expect(runtime).not.toContain("2,940");

  expect(decisions).toContain('id="d-2026-12-27-doc-02"');
  expect(decisions).toContain(
    "## 2026-12-27 — DOC-02: conformance map and measured sizing",
  );
  expect(decisions).toMatch(
    /^- \[2026-12-27 — DOC-02: conformance map and measured sizing\]\(#d-2026-12-27-doc-02\)$/m,
  );
  expect(decisions).toMatch(
    /\| docs \| \[2026-12-27 — DOC-02: conformance map and measured sizing\]\(#d-2026-12-27-doc-02\) \|/,
  );
  expect(decisions).toContain("Correction (DOC-02, 2026-12-27)");
  expect(decisions).toContain("[menard-spec.md](menard-spec.md) §7");
  expect(decisions).toContain("`stdlib/{sys,io,fs,proc,time,sched,net}`");

  const docsDir = join(root, "docs");
  for (const name of readdirSync(docsDir).filter((file) => file.endsWith(".md"))) {
    const text = readFileSync(join(docsDir, name), "utf8");
    expect(text).not.toMatch(/\b(7,020|15,000|2,940|5,070)\b/);
  }
});
