import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

const timeSource = read("stdlib/time.mnd");
const stdlib = read("docs/stdlib.md");
const guide = read("docs/guide.md");

function section(md: string, startHeading: string): string {
  const start = md.indexOf(startHeading);
  expect(start).toBeGreaterThanOrEqual(0);
  const level = startHeading.match(/^#+/)![0].length;
  const rest = md.slice(start + startHeading.length);
  const next = rest.search(new RegExp(`\\n#{1,${level}} `));
  return md.slice(start, next >= 0 ? start + startHeading.length + next : md.length);
}

function leadingComment(source: string): string {
  const out: string[] = [];
  for (const line of source.split("\n")) {
    if (!line.startsWith(";")) break;
    out.push(line);
  }
  return out.join("\n");
}

function flat(text: string): string {
  return text
    .replace(/^\s*;\s?/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

const liveExports = [
  ...timeSource.matchAll(/^pub\s+(?:let|type|record)\s+([A-Za-z0-9_-]+)/gm),
].map((m) => m[1]!);
const timeSection = section(stdlib, "## Time");
const moduleDoc = leadingComment(timeSource);
const guideTime = section(guide, "### Paths, JSON, and time");

describe("Time documentation sync (LIB-11)", () => {
  test("docs/stdlib.md Time section mentions every live export and the ISO subset", () => {
    expect(liveExports).toContain("add-days");
    expect(liveExports).toContain("add-hours");
    expect(liveExports).toContain("add-months");
    expect(liveExports).toContain("day-of-week");
    expect(liveExports).toContain("start-of-day");
    expect(liveExports).toContain("TimeError");
    for (const name of liveExports) expect(timeSection).toContain(`\`${name}`);

    for (const variant of ["InvalidFormat", "InvalidDate", "InvalidTime", "InvalidOffset"]) {
      expect(timeSection).toContain(`\`${variant}\``);
    }
    const timeText = flat(timeSection);
    expect(timeText).toContain("closed");
    expect(timeText).toContain("YYYY-MM-DDTHH:MM:SS.mmm");
    expect(timeText).toContain("`Z` or `±HH:MM`");
    expect(timeText).toContain("proleptic Gregorian");
    expect(timeText).toContain("`0000`–`9999`");
    expect(timeText).toContain("millisecond precision");
    expect(timeText).toContain("no other variants");
    expect(timeText).toContain("+00:00");
  });

  test("module doc and guide state fixed offsets and show a calendar example", () => {
    for (const doc of [flat(moduleDoc), flat(timeSection)]) {
      expect(doc).toMatch(/fixed (?:UTC )?offsets/i);
      expect(doc).toContain("no IANA zone database");
      expect(doc).toContain("no DST");
      expect(doc).toContain("no time-zone conversion");
    }

    const moduleText = flat(moduleDoc);
    expect(moduleText).toContain("YYYY-MM-DDTHH:MM:SS.mmm");
    expect(moduleText).toContain("±HH:MM");
    expect(moduleText).toContain("0000–9999");

    expect(guideTime).toContain('```menard');
    expect(guideTime).toContain("DateTime(2024, 1, 31");
    expect(guideTime).toContain("add-months(jan31, 1)");
    expect(guideTime).toContain("day-of-week(feb)");
    expect(guideTime).toContain("format(from-datetime(feb), feb.offset)");
    expect(guideTime).toContain("February 29");
  });
});
