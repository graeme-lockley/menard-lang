#!/usr/bin/env bun
/**
 * Standard-library stability tiers (LIB-10).
 *
 * One module owns the tier map and checks that every stdlib header, the
 * stability section in docs/stdlib.md, and the §2.8.3 table in
 * docs/menard-spec.md agree, and that user code never imports an @internal
 * module.
 *
 * Run: `bun run tools/stability-lint.ts [root]`, or `make stability-lint`.
 */
import {
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
} from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import type { Ast } from "../host/src/reader/ast.ts";
import { readAll } from "../host/src/reader/read.ts";
import { decodeBytes, resolveImportPath } from "../host/src/interp/imports.ts";

export type StabilityTier = "stable" | "experimental" | "internal";

/** Single source of truth for the library's stability tiers. */
export const STABILITY_TIERS: Readonly<Record<string, StabilityTier>> = {
  "std/basics": "stable",
  "std/maybe": "stable",
  "std/result": "stable",
  "std/list": "stable",
  "std/map": "stable",
  "std/set": "stable",
  "std/tuple": "stable",
  "std/string": "stable",
  "std/string-buffer": "stable",
  "std/char": "stable",
  "std/int": "stable",
  "std/float": "stable",
  "std/random": "stable",
  "std/io": "stable",
  "std/fs": "stable",
  "std/time": "stable",
  "std/path": "stable",
  "std/json": "stable",
  "std/proc": "stable",
  "std/sys": "stable",
  "std/console": "stable",
  "std/cli": "stable",
  "std/test": "stable",
  "std/task": "experimental",
  "std/actor": "experimental",
  "std/supervisor": "experimental",
  "std/net": "experimental",
  "std/http": "experimental",
  "std/rest": "experimental",
  "std/sched": "internal",
};

/** Compiler-owned roots allowed to import an @internal module. */
export const ALLOWED_INTERNAL_IMPORT_ROOTS = [
  "stdlib/",
  "src/",
  "tests/",
] as const;

/** Experimental modules that are native-only (cross the net/TLS seam). */
export const NATIVE_ONLY_MODULES = [
  "std/net",
  "std/http",
  "std/rest",
] as const;

const TIER_TAGS = new Set(["stable", "experimental", "internal"]);
const HEADER_NON_TIER_TAGS = new Set(["module", "test", "test-import"]);
const TIER_LABELS: Record<StabilityTier, string> = {
  stable: "Stable",
  experimental: "Experimental",
  internal: "Internal",
};

type HeaderInfo = {
  moduleLine: string | null;
  markers: string[];
  unknown: string[];
};

function headerLines(source: string): string[] {
  const out: string[] = [];
  for (const line of source.split(/\r?\n/)) {
    if (!line.startsWith(";")) break;
    out.push(line);
  }
  return out;
}

function readHeader(source: string): HeaderInfo {
  let moduleLine: string | null = null;
  const markers: string[] = [];
  const unknown: string[] = [];
  for (const line of headerLines(source)) {
    const tag = line.match(/^\s*;\s*@([A-Za-z][A-Za-z0-9-]*)\b/);
    if (!tag) continue;
    const name = tag[1]!;
    if (TIER_TAGS.has(name)) {
      markers.push(name);
    } else if (name === "module") {
      moduleLine = line.trim();
    } else if (!HEADER_NON_TIER_TAGS.has(name)) {
      unknown.push(name);
    }
  }
  return { moduleLine, markers, unknown };
}

function markdownSection(md: string, heading: string): string | null {
  const start = md.indexOf(heading);
  if (start < 0) return null;
  const level = heading.match(/^#+/)![0].length;
  const rest = md.slice(start + heading.length);
  const next = rest.search(new RegExp(`\\n#{1,${level}} `));
  return md.slice(
    start,
    next >= 0 ? start + heading.length + next : md.length,
  );
}

function modulesByTier(): Record<StabilityTier, string[]> {
  const out: Record<StabilityTier, string[]> = {
    stable: [],
    experimental: [],
    internal: [],
  };
  for (const [module, tier] of Object.entries(STABILITY_TIERS)) {
    out[tier].push(module);
  }
  return out;
}

function checkHeaders(
  root: string,
  errors: string[],
): Set<string> {
  const internalTargets = new Set<string>();
  const stdlibDir = join(root, "stdlib");
  if (!existsSync(stdlibDir) || !statSync(stdlibDir).isDirectory()) {
    errors.push("stdlib/: missing directory");
    return internalTargets;
  }

  const files = readdirSync(stdlibDir)
    .filter((name) => name.endsWith(".mnd") && !name.endsWith(".test.mnd"))
    .sort();
  const seen = new Set<string>();

  for (const name of files) {
    const rel = `stdlib/${name}`;
    const base = name.slice(0, -".mnd".length);
    const module = `std/${base}`;
    seen.add(module);
    const source = readFileSync(join(stdlibDir, name), "utf8");
    const info = readHeader(source);
    const expected = STABILITY_TIERS[module];

    if (!expected) {
      errors.push(`${rel}: ${module} is not in the stability tier table`);
    }

    if (
      info.moduleLine === null ||
      info.moduleLine !== `; @module ${module}`
    ) {
      errors.push(
        `${rel}: missing or wrong module header (expected '; @module ${module}')`,
      );
    }

    for (const tag of info.unknown) {
      errors.push(`${rel}: unknown stability marker @${tag}`);
    }

    if (info.markers.length === 0) {
      const suffix = expected ? ` (expected @${expected})` : "";
      errors.push(`${rel}: missing stability marker${suffix}`);
    } else if (info.markers.length > 1) {
      errors.push(
        `${rel}: duplicate stability markers ${info.markers.map((m) => `@${m}`).join(", ")}`,
      );
    } else if (expected) {
      const actual = info.markers[0]!;
      if (actual !== expected) {
        errors.push(
          `${rel}: stability marker @${actual} does not match tier table @${expected}`,
        );
      }
    }

    if (info.markers.includes("internal")) {
      internalTargets.add(rel);
    }
  }

  for (const module of Object.keys(STABILITY_TIERS)) {
    if (!seen.has(module)) {
      const name = module.slice("std/".length);
      errors.push(
        `stdlib/${name}.mnd: missing module named by the stability tier table`,
      );
    }
  }

  return internalTargets;
}

function checkDocs(root: string, errors: string[]): void {
  const path = join(root, "docs/stdlib.md");
  if (!existsSync(path)) {
    errors.push("docs/stdlib.md: missing file");
    return;
  }
  const md = readFileSync(path, "utf8");
  const section = markdownSection(md, "## Stability tiers");
  if (section === null) {
    errors.push("docs/stdlib.md: missing '## Stability tiers' section");
    return;
  }

  const expected = modulesByTier();
  const listed: Record<StabilityTier, string[]> = {
    stable: [],
    experimental: [],
    internal: [],
  };
  for (const tier of Object.keys(TIER_LABELS) as StabilityTier[]) {
    const label = TIER_LABELS[tier];
    const re = new RegExp(`^- \\*\\*${label}:\\*\\* (.*)$`, "gm");
    const matches = [...section.matchAll(re)];
    if (matches.length !== 1) {
      errors.push(
        `docs/stdlib.md: Stability tiers needs one '- **${label}:** <modules>' line (found ${matches.length})`,
      );
    }
    for (const match of matches) {
      listed[tier].push(
        ...[...(match[1] ?? "").matchAll(/std\/[a-z0-9-]+/g)].map(
          (m) => m[0],
        ),
      );
    }
  }

  for (const tier of Object.keys(TIER_LABELS) as StabilityTier[]) {
    const label = TIER_LABELS[tier];
    const counts = new Map<string, number>();
    for (const module of listed[tier]) {
      counts.set(module, (counts.get(module) ?? 0) + 1);
      const actual = STABILITY_TIERS[module];
      if (!actual) {
        errors.push(
          `docs/stdlib.md: ${module} is listed under ${label} but is not in the tier table`,
        );
      } else if (actual !== tier) {
        errors.push(
          `docs/stdlib.md: ${module} is listed under ${label} but its tier is @${actual}`,
        );
      }
    }
    for (const [module, count] of counts) {
      if (count > 1) {
        errors.push(
          `docs/stdlib.md: ${module} appears ${count} times under ${label}`,
        );
      }
    }
    for (const module of expected[tier]) {
      if ((counts.get(module) ?? 0) !== 1) {
        errors.push(
          `docs/stdlib.md: ${module} must appear once under ${label} in Stability tiers`,
        );
      }
    }
  }

  const lower = section.toLowerCase();
  for (const [needle, what] of [
    ["signature and behaviour", "the stable signature and behaviour promise"],
    ["may change", "the experimental may-change promise"],
    ["no promise", "the internal no-promise policy"],
    ["native-only", "the native-only boundary"],
    ["std/net", "the std/net native-only boundary"],
    ["tls", "the TLS native-only boundary"],
    ["std/http", "the std/http native-only boundary"],
    ["std/rest", "the std/rest native-only boundary"],
    ["mn inter", "the mn inter boundary"],
    ["err(unsupported)", "the Err(Unsupported) boundary"],
  ] as const) {
    if (!lower.includes(needle)) {
      errors.push(`docs/stdlib.md: Stability tiers must state ${what}`);
    }
  }
}

function checkSpec(root: string, errors: string[]): void {
  const path = join(root, "docs/menard-spec.md");
  if (!existsSync(path)) {
    errors.push("docs/menard-spec.md: missing file");
    return;
  }
  const spec = readFileSync(path, "utf8");
  const section = markdownSection(spec, "#### 2.8.3 The standard library");
  if (section === null) {
    errors.push(
      "docs/menard-spec.md: missing '#### 2.8.3 The standard library' section",
    );
    return;
  }

  const rows = new Map<string, string>();
  for (const raw of section.split("\n")) {
    const line = raw.trim();
    if (!line.startsWith("| `std/")) continue;
    const match = line.match(
      /^\|\s*`(std\/[a-z0-9-]+)`\s*\|\s*`@([a-z]+)`\s*\|/,
    );
    if (!match) {
      errors.push(
        `docs/menard-spec.md §2.8.3: malformed tier row (expected '| \`std/<name>\` | \`@<tier>\` | <publishes> |'): ${line}`,
      );
      continue;
    }
    const module = match[1]!;
    const tier = match[2]!;
    if (rows.has(module)) {
      errors.push(`docs/menard-spec.md §2.8.3: duplicate row for ${module}`);
      continue;
    }
    rows.set(module, tier);
  }

  for (const [module, tier] of Object.entries(STABILITY_TIERS)) {
    const actual = rows.get(module);
    if (actual === undefined) {
      errors.push(`docs/menard-spec.md §2.8.3: missing row for ${module}`);
    } else if (actual !== tier) {
      errors.push(
        `docs/menard-spec.md §2.8.3: ${module} is @${actual}, expected @${tier}`,
      );
    }
  }
  for (const module of rows.keys()) {
    if (!(module in STABILITY_TIERS)) {
      errors.push(
        `docs/menard-spec.md §2.8.3: unexpected row for ${module}`,
      );
    }
  }
}

function importSpec(form: Ast): string | null {
  if (form.tag !== "list" || form.elems.length < 2) return null;
  let elems = form.elems;
  const first = elems[0];
  if (
    first?.tag === "sym" &&
    decodeBytes(first.name) === "pub"
  ) {
    elems = elems.slice(1);
  }
  if (elems.length < 2) return null;
  const head = elems[0];
  if (head?.tag !== "sym" || decodeBytes(head.name) !== "import") {
    return null;
  }
  const path = elems[1]!;
  if (path.tag === "sym") return decodeBytes(path.name);
  if (path.tag === "str") return decodeBytes(path.bytes);
  return null;
}

function walkMndFiles(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "build" || name === ".git") {
      continue;
    }
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      walkMndFiles(full, out);
    } else if (name.endsWith(".mnd")) {
      out.push(full);
    }
  }
}

function isAllowedImporter(rel: string): boolean {
  return ALLOWED_INTERNAL_IMPORT_ROOTS.some((prefix) =>
    rel.startsWith(prefix),
  );
}

function checkInternalImports(
  root: string,
  internalTargets: Set<string>,
  errors: string[],
): void {
  const files: string[] = [];
  walkMndFiles(root, files);
  files.sort();

  for (const file of files) {
    const rel = relative(root, file).split(sep).join("/");
    if (isAllowedImporter(rel)) continue;

    const parsed = readAll(readFileSync(file, "utf8"));
    if (!parsed.ok) continue;

    for (const form of parsed.forms) {
      const spec = importSpec(form);
      if (spec === null) continue;
      const resolved = resolveImportPath(rel, spec, null)
        .split("\\")
        .join("/")
        .replace(/^\.\//, "");
      const target = resolved.endsWith(".mnd")
        ? resolved
        : `${resolved}.mnd`;
      const match = target.match(/^stdlib\/([^/]+)\.mnd$/);
      if (!match) continue;
      if (!internalTargets.has(target)) continue;
      const module = `std/${match[1]!}`;
      errors.push(
        `${rel}: imports @internal module ${module} (user code may not import internal modules)`,
      );
    }
  }
}

/**
 * Run every stability-tier check against `root`.
 * Returns one diagnostic string per failure; an empty array is clean.
 */
export function lintStability(root: string): string[] {
  const rootPath = resolve(root);
  const errors: string[] = [];
  const internalTargets = checkHeaders(rootPath, errors);
  checkDocs(rootPath, errors);
  checkSpec(rootPath, errors);
  checkInternalImports(rootPath, internalTargets, errors);
  return errors;
}

if (import.meta.main) {
  const rootArg = process.argv[2];
  const root = rootArg ? resolve(rootArg) : join(import.meta.dir, "..");
  const errors = lintStability(root);
  if (errors.length > 0) {
    for (const error of errors) console.error(error);
    console.error(`\nstability-lint failed: ${errors.length} error(s)`);
    process.exit(1);
  }
  console.log(
    `stability-lint ok: ${Object.keys(STABILITY_TIERS).length} modules, ${Object.keys(TIER_LABELS).length} tiers`,
  );
}
