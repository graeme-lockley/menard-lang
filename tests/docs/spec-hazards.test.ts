import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..");
const spec = readFileSync(join(root, "docs/menard-spec.md"), "utf8");
const flat = (s: string) => s.replace(/\s+/g, " ");

function between(md: string, start: string, end: string): string {
  const i = md.indexOf(start);
  const j = md.indexOf(end, i + start.length);
  expect(i).toBeGreaterThanOrEqual(0);
  expect(j).toBeGreaterThan(i);
  return flat(md.slice(i, j));
}

const hazards = between(spec, "## 6. Known hazards", "## 7. Sizing");

const buildFHazards: Array<{ name: string; test: string; proof: string[] }> = [
  {
    name: "`show` of a composite prints `#<obj>`",
    test: "tests/corpus/show.mnd",
    proof: [
      "tests/corpus/show.mnd",
      "tests/phase2/show-roundtrip.test.ts",
      "tests/phase2/print-values.test.ts",
    ],
  },
  {
    name: "Orderability through `List.sort` disagrees between hosts",
    test: "tests/phase2/float-order.test.ts",
    proof: [
      "tests/phase2/float-order.test.ts",
      "tests/phase2/sort.test.ts",
      "tests/corpus/float-order.mnd",
    ],
  },
  {
    name: "TLS verification gap or a stalled handshake",
    test: "tests/net/net.test.ts",
    proof: [
      "tests/net/net.test.ts",
      "tests/net/tls-verify.mnd",
      "tests/net/tls-reject.mnd",
      "tests/net/tls-classify.mnd",
      "tests/net/tls-stall.mnd",
    ],
  },
  {
    name: "HTTP accepts an unbounded request body, or a header lookup is case-sensitive",
    test: "tests/http/hygiene.mnd",
    proof: ["tests/http/hygiene.mnd", "tests/http/http.test.ts"],
  },
  {
    name: "`Mailbox.close` wakes only a fixed batch of waiters",
    test: "tests/actor/close-many-waiters.mnd",
    proof: ["tests/actor/close-many-waiters.mnd", "tests/actor/actor.test.ts"],
  },
  {
    name: "Cross-module `Task.spawn-in` loses GC roots and flakes under stress",
    test: "tests/task/basic.mnd",
    proof: ["tests/task/basic.mnd", "tests/task/task.test.ts"],
  },
];

test("spec §6 records the six Build F hazards with proofs that exist", () => {
  expect(hazards).toContain(
    "| Hazard | Likelihood | Impact | Mitigation |",
  );
  for (const hazard of buildFHazards) {
    expect(hazards).toContain(hazard.name);
    for (const rel of hazard.proof) {
      expect(hazards).toContain(rel);
      expect(existsSync(join(root, rel))).toBe(true);
    }
  }
  // The two code seams named by the fix must also exist.
  for (const rel of ["runtime/src/equal.c", "host/src/interp/float-order.ts"]) {
    expect(hazards).toContain(rel);
    expect(existsSync(join(root, rel))).toBe(true);
  }
  // The spawn-in hazard is open; the row must not claim it is fixed.
  expect(hazards).toContain("Open hazard:");
  expect(hazards).toContain("CONC-09");
});

test("spec §6 rows are complete table rows with four columns", () => {
  const i = spec.indexOf("## 6. Known hazards");
  const j = spec.indexOf("## 7. Sizing", i);
  expect(i).toBeGreaterThanOrEqual(0);
  expect(j).toBeGreaterThan(i);
  const rows = spec
    .slice(i, j)
    .split("\n")
    .filter((line) => line.startsWith("| "));
  for (const hazard of buildFHazards) {
    const row = rows.find((line) => line.includes(hazard.name));
    expect(row).toBeDefined();
    const cells = row!.split("|");
    // Leading/trailing empty cells around exactly four columns.
    expect(cells.length).toBe(6);
    expect(cells.slice(1, 5).every((c) => c.trim().length > 0)).toBe(true);
  }
});

test("spec has no temporal or historical narrative language", () => {
  const banned = [
    "currently",
    "recent addition",
    "was previously",
    "not in this version",
    "now or in future",
    "there will not be one",
    "All of them have passed",
    "was built in steps",
    "Blocks phase",
    "phases 2–3",
    "phase 2's inner loop",
    "from day one",
    "How it was built",
  ];
  for (const phrase of banned) {
    expect(spec).not.toContain(phrase);
  }
});

test("spec §5 is present-tense and its internal §5 references resolve", () => {
  expect(spec).toContain("## 5. How the bootstrap works");
  expect(spec).toContain("The bootstrap chain has six stages.");
  for (const phrase of [
    "The interpreter is the oracle.",
    "The compiler is written in Menard and developed by running it on the interpreter.",
    "The collector is precise.",
  ]) {
    expect(flat(spec)).toContain(phrase);
  }
  // Every prose §5 reference still has a section to point at.
  expect(spec.match(/§5/g)!.length).toBeGreaterThanOrEqual(5);
});
