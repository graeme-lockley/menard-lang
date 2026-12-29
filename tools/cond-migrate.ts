/**
 * One-shot migration: restore nested `if ... | if ...` chains to `cond`.
 * Temporary TOOL-01 repair; removed after the tree is converted.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { astEqual, readAll } from "../host/src/reader/index.ts";
import type { Ast } from "../host/src/reader/index.ts";
import { lex } from "../host/src/reader/lex.ts";
import type { Tok } from "../host/src/reader/lex.ts";
import { desugarAll } from "../host/src/desugar/index.ts";
import { formatSource } from "../host/src/fmt/format.ts";
import { scanTrivia } from "../host/src/fmt/trivia.ts";
import type { TriviaItem } from "../host/src/fmt/trivia.ts";

export type AuditEntry = {
  path: string;
  line: number;
  arms: number;
  decision: "convert" | "skip";
  reason: string;
};

export type ParseFailure = { path: string; message: string };

export type AuditReport = {
  entries: AuditEntry[];
  skippedFiles: { path: string; reason: string }[];
  parseFailures: ParseFailure[];
  inlineIfCount: number;
  filesScanned: number;
};

export type MigrateOk = {
  ok: true;
  bytes: Uint8Array;
  changed: boolean;
  conversions: number;
};

export type MigrateErr = { ok: false; message: string };

export type MigrateResult = MigrateOk | MigrateErr;

type IfNode = Ast & { tag: "list"; kind: "paren" };

type ChainCandidate = {
  kind: "chain" | "allowlist";
  outer: IfNode;
  chain: IfNode[];
  finalElse: Ast;
};

type Analysis = {
  chains: ChainCandidate[];
  inlineIfCount: number;
};

type ExprRange = { start: number; end: number; startTok: number; endTok: number };

type PreparedCandidate = {
  cand: ChainCandidate;
  clauses: { test: ExprRange; body: ExprRange }[];
  implicitElse: boolean;
  finalElse: ExprRange | null;
  rangeStart: number;
  rangeEnd: number;
};

function tokenAtStart(toks: Tok[], pos: number): number {
  let lo = 0;
  let hi = toks.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const start = toks[mid]!.span.start;
    if (start === pos) return mid;
    if (start < pos) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}

function firstTokenAtOrAfter(toks: Tok[], pos: number): number {
  let lo = 0;
  let hi = toks.length - 1;
  let ans = toks.length;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (toks[mid]!.span.start >= pos) {
      ans = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  return ans;
}

function tokenEndingAt(toks: Tok[], end: number): number {
  let lo = 0;
  let hi = toks.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (toks[mid]!.span.end >= end) {
      ans = mid;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }
  if (ans < 0 || toks[ans]!.span.end !== end) return -1;
  return ans;
}

/**
 * Source range of an AST expression including grouping parentheses that the
 * reader omits from expression spans. `contextStart` is the byte just after
 * the syntax token preceding the expression (`(`, `->` or `|`).
 */
function isPunct(tok: Tok | undefined, text: string): boolean {
  return tok !== undefined && tok.kind === "punct" && tok.text === text;
}

function isOp(tok: Tok | undefined, text: string): boolean {
  return tok !== undefined && tok.kind === "op" && tok.text === text;
}

function isKw(tok: Tok | undefined, text: string): boolean {
  return tok !== undefined && tok.kind === "kw" && tok.text === text;
}

function expressionRange(
  toks: Tok[],
  contextStart: number,
  ast: Ast,
): { ok: true; range: ExprRange } | { ok: false; message: string } {
  const startTok = firstTokenAtOrAfter(toks, contextStart);
  if (startTok >= toks.length || toks[startTok]!.kind === "eof") {
    return { ok: false, message: "missing expression token" };
  }
  const coreStartTok = tokenAtStart(toks, ast.span.start);
  if (coreStartTok < 0) {
    return { ok: false, message: "expression start token not found" };
  }
  if (startTok > coreStartTok) {
    return {
      ok: false,
      message: `expression range starts after core (context=${contextStart}, ast=${ast.span.start}, first=${toks[startTok]!.span.start}:${toks[startTok]!.text}, core=${toks[coreStartTok]!.span.start}:${toks[coreStartTok]!.text})`,
    };
  }
  for (let i = startTok; i < coreStartTok; i++) {
    if (!isPunct(toks[i]!, "(")) {
      return { ok: false, message: `unexpected token before expression: ${toks[i]!.text}` };
    }
  }
  const coreEndTok = tokenEndingAt(toks, ast.span.end);
  if (coreEndTok < 0 || coreEndTok < coreStartTok) {
    return { ok: false, message: "expression end token not found" };
  }
  let depth = 0;
  for (let i = startTok; i <= coreEndTok; i++) {
    if (isPunct(toks[i]!, "(")) depth++;
    else if (isPunct(toks[i]!, ")")) depth--;
    if (depth < 0) return { ok: false, message: "unbalanced parentheses in expression" };
  }
  let endTok = coreEndTok;
  let end = ast.span.end;
  let j = coreEndTok + 1;
  while (depth > 0) {
    if (j >= toks.length || toks[j]!.kind === "eof") {
      return { ok: false, message: "unclosed grouping parenthesis" };
    }
    if (!isPunct(toks[j]!, ")")) {
      return { ok: false, message: "expected closing grouping parenthesis" };
    }
    depth--;
    endTok = j;
    end = toks[j]!.span.end;
    j++;
  }
  return {
    ok: true,
    range: {
      start: toks[startTok]!.span.start,
      end,
      startTok,
      endTok,
    },
  };
}

function prepareCandidate(
  cand: ChainCandidate,
  toks: Tok[],
): { ok: true; prepared: PreparedCandidate } | { ok: false; message: string } {
  const clauses: { test: ExprRange; body: ExprRange }[] = [];
  let pendingWraps = 0;
  let finalElse: ExprRange | null = null;
  let implicitElse = false;
  let rangeEnd = -1;
  let lastEndTok = -1;

  for (let i = 0; i < cand.chain.length; i++) {
    const node = cand.chain[i]!;
    const isLast = i === cand.chain.length - 1;
    const kwIdx = tokenAtStart(toks, node.span.start);
    if (kwIdx < 0 || !isKw(toks[kwIdx], "if")) {
      return { ok: false, message: "expected if keyword token" };
    }
    const openIdx = kwIdx + 1;
    if (!isPunct(toks[openIdx], "(")) {
      return { ok: false, message: "expected ( after if" };
    }
    let depth = 0;
    let closeIdx = -1;
    for (let j = openIdx; j < toks.length && toks[j]!.kind !== "eof"; j++) {
      if (isPunct(toks[j], "(")) depth++;
      else if (isPunct(toks[j], ")")) {
        depth--;
        if (depth === 0) {
          closeIdx = j;
          break;
        }
      }
    }
    if (closeIdx < 0) return { ok: false, message: "unclosed if condition" };
    const arrowIdx = closeIdx + 1;
    if (!isOp(toks[arrowIdx], "->")) {
      return { ok: false, message: "expected -> after if condition" };
    }
    const testRes = expressionRange(
      toks,
      toks[openIdx]!.span.end,
      node.elems[1]!,
    );
    if (!testRes.ok) return testRes;
    const bodyRes = expressionRange(
      toks,
      toks[arrowIdx]!.span.end,
      node.elems[2]!,
    );
    if (!bodyRes.ok) return bodyRes;
    clauses.push({ test: testRes.range, body: bodyRes.range });

    if (!isLast) {
      const sepIdx = bodyRes.range.endTok + 1;
      if (!isOp(toks[sepIdx], "|")) {
        return { ok: false, message: "expected | between if arms" };
      }
      const nextKw = tokenAtStart(toks, cand.chain[i + 1]!.span.start);
      if (nextKw < 0 || !isKw(toks[nextKw], "if")) {
        return { ok: false, message: "expected nested if keyword" };
      }
      for (let j = sepIdx + 1; j < nextKw; j++) {
        if (!isPunct(toks[j], "(")) {
          return { ok: false, message: "unexpected token before nested if" };
        }
        pendingWraps++;
      }
      continue;
    }

    implicitElse = isEmptyParen(cand.finalElse) &&
      cand.finalElse.span.start <= node.span.start;
    lastEndTok = bodyRes.range.endTok;
    rangeEnd = bodyRes.range.end;
    if (!implicitElse) {
      const sepIdx = bodyRes.range.endTok + 1;
      if (!isOp(toks[sepIdx], "|")) {
        return { ok: false, message: "expected | before else" };
      }
      const elseRes = expressionRange(
        toks,
        toks[sepIdx]!.span.end,
        cand.finalElse,
      );
      if (!elseRes.ok) return elseRes;
      finalElse = elseRes.range;
      lastEndTok = elseRes.range.endTok;
      rangeEnd = elseRes.range.end;
    }
  }

  let j = lastEndTok + 1;
  while (pendingWraps > 0) {
    if (!isPunct(toks[j], ")")) {
      return { ok: false, message: "expected closing wrapper parenthesis" };
    }
    pendingWraps--;
    rangeEnd = toks[j]!.span.end;
    j++;
  }

  return {
    ok: true,
    prepared: {
      cand,
      clauses,
      implicitElse,
      finalElse,
      rangeStart: cand.outer.span.start,
      rangeEnd,
    },
  };
}

function ascii(text: string): Uint8Array {
  return Buffer.from(text, "latin1");
}

function headName(a: Ast): string | null {
  if (a.tag !== "list" || a.kind !== "paren" || a.elems.length === 0) return null;
  const h = a.elems[0]!;
  if (h.tag !== "sym") return null;
  return Buffer.from(h.name).toString("utf8");
}

function isList(a: Ast | undefined): a is Ast & { tag: "list" } {
  return a !== undefined && a.tag === "list";
}

function isIf(a: Ast | undefined): a is IfNode {
  return isList(a) && a.kind === "paren" && headName(a) === "if" && a.elems.length >= 4;
}

function isEmptyParen(a: Ast | undefined): boolean {
  return isList(a) && a.kind === "paren" && a.elems.length === 0;
}

function sliceText(bytes: Uint8Array, start: number, end: number): string {
  return Buffer.from(bytes.subarray(start, end)).toString("utf8");
}

function isScAllowlist(node: IfNode, bytes: Uint8Array): boolean {
  const test = node.elems[1]!;
  return sliceText(bytes, test.span.start, test.span.end).trim() ===
    "List.any(is-negative, numbers)";
}

function isDesugarOkAllowlist(node: IfNode): boolean {
  const test = node.elems[1]!;
  const body = node.elems[2]!;
  const els = node.elems[3]!;
  return (
    test.tag === "bool" &&
    test.value === true &&
    headName(body) === "do" &&
    isEmptyParen(els)
  );
}

function isAllowlistSingle(node: IfNode, bytes: Uint8Array): boolean {
  return isScAllowlist(node, bytes) || isDesugarOkAllowlist(node);
}

function analyzeForms(forms: Ast[], bytes: Uint8Array): Analysis {
  const chains: ChainCandidate[] = [];
  let inlineIfCount = 0;

  function visit(a: Ast, continuation = false): void {
    if (!isList(a)) return;
    if (a.kind === "bracket") {
      for (const e of a.elems) visit(e, false);
      return;
    }
    if (headName(a) === "cond") {
      for (let i = 1; i < a.elems.length; i++) {
        const clause = a.elems[i]!;
        if (isList(clause) && clause.kind === "paren") {
          for (let j = 0; j < clause.elems.length; j++) visit(clause.elems[j]!, false);
        } else {
          visit(clause, false);
        }
      }
      return;
    }
    if (isIf(a)) {
      if (!continuation && isIf(a.elems[3])) {
        const chain: IfNode[] = [];
        let cur: IfNode = a;
        let finalElse: Ast = a.elems[3]!;
        for (;;) {
          chain.push(cur);
          const els = cur.elems[3]!;
          if (isIf(els)) {
            cur = els;
            finalElse = els.elems[3]!;
          } else {
            finalElse = els;
            break;
          }
        }
        chains.push({ kind: "chain", outer: a, chain, finalElse });
        for (const node of chain) {
          visit(node.elems[1]!, false);
          visit(node.elems[2]!, false);
        }
        if (!isIf(finalElse)) visit(finalElse, false);
        return;
      }
      if (!continuation && chainlessAllowlist(a, bytes)) {
        chains.push({
          kind: "allowlist",
          outer: a,
          chain: [a],
          finalElse: a.elems[3]!,
        });
      } else if (!continuation) {
        inlineIfCount++;
      }
      visit(a.elems[1]!, false);
      visit(a.elems[2]!, false);
      visit(a.elems[3]!, continuation && isIf(a.elems[3]));
      return;
    }
    for (let i = 1; i < a.elems.length; i++) visit(a.elems[i]!, false);
  }

  function chainlessAllowlist(node: IfNode, source: Uint8Array): boolean {
    // Only match allowlisted single-arm sites that are not part of a chain.
    return isAllowlistSingle(node, source);
  }

  for (const form of forms) visit(form, false);
  return { chains, inlineIfCount };
}

function lineAt(bytes: Uint8Array, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset && i < bytes.length; i++) {
    if (bytes[i] === 0x0a) line++;
  }
  return line;
}

function lineStartAt(bytes: Uint8Array, offset: number): number {
  let i = offset;
  while (i > 0 && bytes[i - 1] !== 0x0a) i--;
  return i;
}

function lineIndentAt(bytes: Uint8Array, offset: number): number {
  const start = lineStartAt(bytes, offset);
  let n = 0;
  while (start + n < bytes.length && bytes[start + n] === 0x20) n++;
  return n;
}

function colAt(bytes: Uint8Array, offset: number): number {
  return offset - lineStartAt(bytes, offset);
}

function collectComments(
  bytes: Uint8Array,
  trivia: TriviaItem[],
  start: number,
  end: number,
): Uint8Array[] {
  if (end <= start) return [];
  const out: Uint8Array[] = [];
  for (const item of trivia) {
    if (item.kind !== "comment") continue;
    if (item.start < start || item.start >= end) continue;
    let cs = item.start;
    while (cs < bytes.length && (bytes[cs] === 0x20 || bytes[cs] === 0x09)) cs++;
    let te = item.end;
    if (te > cs && bytes[te - 1] === 0x0a) te--;
    out.push(bytes.slice(cs, te));
  }
  return out;
}

function containsNewline(bytes: Uint8Array): boolean {
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === 0x0a) return true;
  }
  return false;
}

/** Slice a token range and shift continuation-line indentation by delta. */
function sliceShifted(
  bytes: Uint8Array,
  start: number,
  end: number,
  delta: number,
): Uint8Array {
  const part = bytes.subarray(start, end);
  if (delta === 0 || !containsNewline(part)) return part.slice();
  const chunks: Uint8Array[] = [];
  let lineStart = 0;
  for (let i = 0; i < part.length; i++) {
    if (part[i] !== 0x0a) continue;
    chunks.push(part.subarray(lineStart, i + 1));
    lineStart = i + 1;
    let spaces = 0;
    while (lineStart + spaces < part.length && part[lineStart + spaces] === 0x20) {
      spaces++;
    }
    const next = Math.max(0, spaces + delta);
    chunks.push(new Uint8Array(next).fill(0x20));
    lineStart += spaces;
    i = lineStart - 1;
  }
  if (lineStart < part.length) chunks.push(part.subarray(lineStart));
  return concat(chunks);
}

function concat(chunks: Uint8Array[]): Uint8Array {
  let length = 0;
  for (const c of chunks) length += c.length;
  const out = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

function buildReplacement(
  prepared: PreparedCandidate,
  bytes: Uint8Array,
  trivia: TriviaItem[],
): Uint8Array {
  const cand = prepared.cand;
  const chainStart = prepared.rangeStart;
  const baseIndent = lineIndentAt(bytes, chainStart);
  const barIndent = baseIndent + 2;
  const chunks: Uint8Array[] = [];
  let prevBodyEnd = chainStart;

  const pushComments = (comments: Uint8Array[]): void => {
    for (const c of comments) {
      chunks.push(new Uint8Array(barIndent).fill(0x20));
      chunks.push(c);
      chunks.push(ascii("\n"));
    }
  };

  for (let i = 0; i < cand.chain.length; i++) {
    const node = cand.chain[i]!;
    const test = prepared.clauses[i]!.test;
    const body = prepared.clauses[i]!.body;
    pushComments(collectComments(bytes, trivia, prevBodyEnd, test.start));
    pushComments(collectComments(bytes, trivia, test.end, body.start));

    if (i === 0) chunks.push(ascii("cond\n"));
    chunks.push(new Uint8Array(barIndent).fill(0x20));
    chunks.push(ascii("| "));

    const oldTestCol = colAt(bytes, test.start);
    const newTestCol = barIndent + 2;
    chunks.push(sliceShifted(bytes, test.start, test.end, newTestCol - oldTestCol));
    chunks.push(ascii(" ->"));

    const bodyBytes = bytes.slice(body.start, body.end);
    if (containsNewline(bodyBytes) || headName(node.elems[2]!) === "match" ||
      headName(node.elems[2]!) === "cond" || headName(node.elems[2]!) === "if" ||
      headName(node.elems[2]!) === "loop") {
      const bodyCol = colAt(bytes, body.start);
      chunks.push(ascii("\n"));
      chunks.push(new Uint8Array(bodyCol).fill(0x20));
      chunks.push(bodyBytes);
    } else {
      chunks.push(ascii(" "));
      chunks.push(bodyBytes);
    }
    chunks.push(ascii("\n"));
    prevBodyEnd = body.end;
  }

  const finalElse = prepared.finalElse;
  if (finalElse) {
    pushComments(collectComments(bytes, trivia, prevBodyEnd, finalElse.start));
  } else if (prepared.implicitElse) {
    pushComments(collectComments(bytes, trivia, prevBodyEnd, prepared.rangeEnd));
  }
  chunks.push(new Uint8Array(barIndent).fill(0x20));
  chunks.push(ascii("| else ->"));
  if (prepared.implicitElse || !finalElse) {
    chunks.push(ascii(" ()"));
  } else {
    const elseBytes = bytes.slice(finalElse.start, finalElse.end);
    if (containsNewline(elseBytes) || headName(cand.finalElse) === "match" ||
      headName(cand.finalElse) === "cond" || headName(cand.finalElse) === "if" ||
      headName(cand.finalElse) === "loop") {
      const elseCol = colAt(bytes, finalElse.start);
      chunks.push(ascii("\n"));
      chunks.push(new Uint8Array(elseCol).fill(0x20));
      chunks.push(elseBytes);
    } else {
      chunks.push(ascii(" "));
      chunks.push(elseBytes);
    }
  }
  return concat(chunks);
}

function selectNonOverlapping(cands: ChainCandidate[]): ChainCandidate[] {
  const sorted = [...cands].sort(
    (a, b) => a.outer.span.start - b.outer.span.start || b.outer.span.end - a.outer.span.end,
  );
  const selected: ChainCandidate[] = [];
  let lastEnd = -1;
  for (const c of sorted) {
    if (c.outer.span.start < lastEnd) continue;
    selected.push(c);
    lastEnd = c.outer.span.end;
  }
  return selected;
}

function desugarsEqual(before: Ast[], after: Ast[]): boolean {
  if (before.length !== after.length) return false;
  for (let i = 0; i < before.length; i++) {
    if (!astEqual(before[i]!, after[i]!)) return false;
  }
  return true;
}

/** Byte-span migrate a single file, verifying desugar equality and idempotence. */
export function migrateSource(source: Uint8Array): MigrateResult {
  const originalRead = readAll(source);
  if (!originalRead.ok) {
    return { ok: false, message: `parse failed: ${originalRead.error.message}` };
  }
  const originalDesugar = desugarAll(originalRead.forms);
  if (!originalDesugar.ok) {
    return {
      ok: false,
      message: `desugar failed: ${originalDesugar.diagnostics.map((d) => d.message).join("; ")}`,
    };
  }

  let bytes: Uint8Array = source.slice();
  let conversions = 0;

  for (let pass = 0; pass < 1000; pass++) {
    const read = readAll(bytes);
    if (!read.ok) return { ok: false, message: `parse failed: ${read.error.message}` };
    const analysis = analyzeForms(read.forms, bytes);
    if (analysis.chains.length === 0) break;

    const lexResult = lex(bytes);
    if (!lexResult.ok) {
      return { ok: false, message: `lex failed: ${lexResult.error.message}` };
    }
    const selected = selectNonOverlapping(analysis.chains);
    const triviaResult = scanTrivia(bytes);
    if (!triviaResult.ok) {
      return { ok: false, message: `trivia scan failed: ${triviaResult.message}` };
    }
    const chunks: Uint8Array[] = [];
    let cursor = 0;
    for (const cand of selected) {
      const preparedRes = prepareCandidate(cand, lexResult.toks);
      if (!preparedRes.ok) {
        return {
          ok: false,
          message: `prepare failed at line ${lineAt(bytes, cand.outer.span.start)}: ${preparedRes.message}`,
        };
      }
      const prepared = preparedRes.prepared;
      chunks.push(bytes.subarray(cursor, prepared.rangeStart));
      chunks.push(buildReplacement(prepared, bytes, triviaResult.items));
      cursor = prepared.rangeEnd;
    }
    chunks.push(bytes.subarray(cursor));
    const edited = concat(chunks);
    const formatted = formatSource(edited);
    if (!formatted.ok) {
      return {
        ok: false,
        message: `format failed: ${formatted.message}${
          formatted.span ? ` at line ${lineAt(edited, formatted.span.start)}` : ""
        }`,
      };
    }
    bytes = formatted.bytes;
    conversions += selected.length;

    const afterRead = readAll(bytes);
    if (!afterRead.ok) {
      return { ok: false, message: `post-parse failed: ${afterRead.error.message}` };
    }
    const afterDesugar = desugarAll(afterRead.forms);
    if (!afterDesugar.ok) {
      return {
        ok: false,
        message: `post-desugar failed: ${afterDesugar.diagnostics.map((d) => d.message).join("; ")}`,
      };
    }
    if (!desugarsEqual(originalDesugar.forms, afterDesugar.forms)) {
      let differing = -1;
      const n = Math.max(originalDesugar.forms.length, afterDesugar.forms.length);
      for (let i = 0; i < n; i++) {
        const a = originalDesugar.forms[i];
        const b = afterDesugar.forms[i];
        if (!a || !b || !astEqual(a, b)) {
          differing = i;
          break;
        }
      }
      return {
        ok: false,
        message: `desugared AST changed at form ${differing}`,
      };
    }
  }

  return {
    ok: true,
    bytes,
    changed: conversions > 0,
    conversions,
  };
}

function walkMnd(root: string, dir: string, acc: string[]): void {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walkMnd(root, p, acc);
    else if (name.endsWith(".mnd")) acc.push(p);
  }
}

function relPath(root: string, path: string): string {
  return relative(root, path).split(sep).join("/");
}

/** Audit every .mnd under src, stdlib, examples and tests. */
export function auditTree(root: string): AuditReport {
  const files: string[] = [];
  for (const dir of ["src", "stdlib", "examples", "tests"]) {
    walkMnd(root, join(root, dir), files);
  }
  files.sort();

  const report: AuditReport = {
    entries: [],
    skippedFiles: [],
    parseFailures: [],
    inlineIfCount: 0,
    filesScanned: 0,
  };

  for (const file of files) {
    const rel = relPath(root, file);
    report.filesScanned++;
    const bytes = new Uint8Array(readFileSync(file));
    const negative = rel.startsWith("tests/negative/");
    if (negative) {
      report.skippedFiles.push({ path: rel, reason: "negative-fixture" });
    }
    const read = readAll(bytes);
    if (!read.ok) {
      report.parseFailures.push({ path: rel, message: read.error.message });
      continue;
    }
    if (negative) {
      const analysis = analyzeForms(read.forms, bytes);
      for (const cand of analysis.chains) {
        report.entries.push({
          path: rel,
          line: lineAt(bytes, cand.outer.span.start),
          arms: cand.chain.length,
          decision: "skip",
          reason: "negative-fixture",
        });
      }
      report.inlineIfCount += analysis.inlineIfCount;
      continue;
    }
    const analysis = analyzeForms(read.forms, bytes);
    report.inlineIfCount += analysis.inlineIfCount;
    for (const cand of analysis.chains) {
      report.entries.push({
        path: rel,
        line: lineAt(bytes, cand.outer.span.start),
        arms: cand.chain.length,
        decision: "convert",
        reason: cand.kind === "allowlist" ? "allowlist-historical-cond" : "nested-if-chain",
      });
    }
  }

  report.entries.sort(
    (a, b) => a.path.localeCompare(b.path) || a.line - b.line || a.arms - b.arms,
  );
  report.skippedFiles.sort((a, b) => a.path.localeCompare(b.path));
  report.parseFailures.sort((a, b) => a.path.localeCompare(b.path));
  return report;
}

export function formatAuditReport(report: AuditReport): string {
  const lines: string[] = [];
  for (const e of report.entries) {
    lines.push(
      `${e.decision.toUpperCase()} path=${e.path} line=${e.line} arms=${e.arms} reason=${e.reason}`,
    );
  }
  lines.push("Skipped categories:");
  lines.push(`  inline single-test if: ${report.inlineIfCount}`);
  lines.push(`  negative fixtures: ${report.skippedFiles.length} files`);
  for (const f of report.skippedFiles) {
    lines.push(`    SKIP path=${f.path} reason=${f.reason}`);
  }
  lines.push(`  parse failures: ${report.parseFailures.length}`);
  for (const f of report.parseFailures) {
    lines.push(`    PARSE_FAIL path=${f.path} message=${f.message}`);
  }
  lines.push(`Files scanned: ${report.filesScanned}`);
  return lines.join("\n") + "\n";
}

function main(argv: string[]): number {
  const root = process.cwd();
  if (argv.includes("--report")) {
    const report = auditTree(root);
    process.stdout.write(formatAuditReport(report));
    return 0;
  }
  if (argv.includes("--write")) {
    const report = auditTree(root);
    const byPath = new Map<string, number>();
    for (const e of report.entries) {
      if (e.decision !== "convert") continue;
      byPath.set(e.path, (byPath.get(e.path) ?? 0) + 1);
    }
    let failures = 0;
    let written = 0;
    let conversions = 0;
    for (const rel of [...byPath.keys()].sort()) {
      const file = join(root, ...rel.split("/"));
      const bytes = new Uint8Array(readFileSync(file));
      const result = migrateSource(bytes);
      if (!result.ok) {
        failures++;
        process.stderr.write(`REFUSE path=${rel} reason=${result.message}\n`);
        continue;
      }
      if (!result.changed) continue;
      const formatted = formatSource(result.bytes);
      if (!formatted.ok) {
        failures++;
        process.stderr.write(`REFUSE path=${rel} reason=format check failed\n`);
        continue;
      }
      if (formatted.changed) {
        failures++;
        process.stderr.write(`REFUSE path=${rel} reason=not fmt-clean after migration\n`);
        continue;
      }
      writeFileSync(file, result.bytes);
      written++;
      conversions += result.conversions;
      process.stdout.write(`WRITE path=${rel} conversions=${result.conversions}\n`);
    }
    process.stdout.write(
      `SUMMARY written=${written} conversions=${conversions} failures=${failures}\n`,
    );
    return failures > 0 ? 1 : 0;
  }
  process.stderr.write("usage: bun run tools/cond-migrate.ts --report | --write\n");
  return 2;
}

if (import.meta.main) {
  process.exitCode = main(process.argv.slice(2));
}
