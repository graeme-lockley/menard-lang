import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const readme = readFileSync(join(join(import.meta.dir, "..", "..", ".."), ".ai-harness/README.md"), "utf8");

const root = join(import.meta.dir, "..", "..", "..");
const board = readFileSync(join(root, ".ai-harness/boards/build.board.yaml"), "utf8");

// Slice the YAML by column block: from a `- id: <name>` item under `columns:` to the next
// top-level column item. Lines are kept verbatim so assertions read the live board text.
function columnBlock(id: string): string {
  const lines = board.split("\n");
  const start = lines.findIndex((line) => line === `  - id: ${id}`);
  expect(start).toBeGreaterThanOrEqual(0);
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^  - id: /.test(lines[i]!)) {
      end = i;
      break;
    }
  }
  return lines.slice(start, end).join("\n");
}

function columnIds(): string[] {
  return board
    .split("\n")
    .map((line) => line.match(/^  - id: (.+)$/)?.[1])
    .filter((id): id is string => id !== undefined);
}

function reworkOf(block: string): { column: string; limit: number } | null {
  const match = block.match(/^    rework: \{ column: ([a-z-]+), limit: (\d+) \}$/m);
  if (!match) return null;
  return { column: match[1]!, limit: Number(match[2]) };
}

function gatesOf(block: string): { id: string; run: string }[] {
  const gates: { id: string; run: string }[] = [];
  const lines = block.split("\n");
  const start = lines.findIndex((l) => /^    gates:$/.test(l));
  if (start < 0) return gates;
  const gateLines = lines.slice(start + 1);
  for (const line of gateLines) {
    const id = line.match(/^      - id: (.+)$/)?.[1];
    if (id) gates.push({ id, run: "" });
    const run = line.match(/^        run: (.+)$/)?.[1];
    if (run && gates.length > 0) gates[gates.length - 1]!.run = run;
  }
  return gates;
}

function actionRunOf(block: string): string | null {
  const actionStart = block.indexOf("\n    action:\n");
  if (actionStart < 0) return null;
  const rest = block.slice(actionStart + 1);
  const gatesStart = rest.indexOf("\n    gates:");
  const actionBlock = gatesStart >= 0 ? rest.slice(0, gatesStart) : rest;
  return actionBlock.match(/^      run: (.+)$/m)?.[1] ?? null;
}

function publishTypeOf(block: string): string | null {
  const start = block.indexOf("\n    publish:\n");
  if (start < 0) return null;
  const rest = block.slice(start + "\n    publish:\n".length);
  return rest.match(/^      type: (.+)$/m)?.[1] ?? null;
}

// The `After` cell of a Delivery path table row, keyed by the column name in the first cell.
function deliveryAfter(column: string): string {
  const row = readme
    .split("\n")
    .find((line) => line.startsWith(`| \`${column}\` |`));
  expect(row).toBeDefined();
  const cells = row!.split("|");
  return cells[cells.length - 2]!.trim();
}

describe("pr column rework", () => {
  test("pr conflict-free reworks to rebase with limit 2", () => {
    expect(reworkOf(columnBlock("pr"))).toEqual({ column: "rebase", limit: 2 });
    // The rework target exists and closes the chain pr → rebase → build.
    expect(columnIds()).toContain("rebase");
    expect(reworkOf(columnBlock("rebase"))).toEqual({ column: "build", limit: 2 });
    expect(columnIds()).toContain("build");
  });

  test("pr keeps conflict-free then pr-open gates and lands", () => {
    const pr = columnBlock("pr");
    expect(actionRunOf(pr)).toBe("bash .ai-harness/gates/open-pr.sh");
    expect(gatesOf(pr)).toEqual([
      { id: "conflict-free", run: "bash .ai-harness/gates/conflict-free.sh" },
      { id: "pr-open", run: "bash .ai-harness/gates/pr-open.sh" },
    ]);
    expect(publishTypeOf(pr)).toBe("keep");
    // Clean path: pr is followed by land, which publishes by landing.
    const ids = columnIds();
    expect(ids[ids.indexOf("pr") + 1]).toBe("land");
    expect(publishTypeOf(columnBlock("land"))).toBe("land");
  });

  test("harness README delivery table matches the live rework edges", () => {
    expect(deliveryAfter("pr")).toContain("conflict-free");
    expect(deliveryAfter("pr")).toContain("pr-open");
    expect(deliveryAfter("pr")).toContain("rework `pr → rebase`");
    expect(deliveryAfter("rebase")).toContain("rework `rebase → build`");
    expect(deliveryAfter("review")).toContain("rework `review → build`");
  });
});
