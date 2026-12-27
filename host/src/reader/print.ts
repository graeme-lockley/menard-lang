import type { Ast } from "./ast.ts";
import { formatFloat } from "../interp/float-text.ts";

const dec = new TextDecoder();

function txt(a: Ast): string | null {
  return a.tag === "sym" ? dec.decode(a.name) : null;
}

function isList(a: Ast, kind?: "paren" | "bracket"): a is Ast & { tag: "list" } {
  return a.tag === "list" && (kind === undefined || a.kind === kind);
}

function head(a: Ast): string | null {
  if (!isList(a, "paren") || a.elems.length === 0) return null;
  return txt(a.elems[0]!);
}

const OPS = new Set(["+", "-", "*", "/", "%", "<", ">", "<=", ">=", "=", "??"]);

const OP_PREC: Record<string, number> = {
  "??": 0,
  "=": 4,
  "<": 4,
  ">": 4,
  "<=": 4,
  ">=": 4,
  "+": 5,
  "-": 5,
  "*": 6,
  "/": 6,
  "%": 6,
};

/** Optional leading-trivia hook used by `mn fmt` (TOOL-01). */
export type LeadingLookup = (ast: Ast, ind: number) => string;

let leadingLookup: LeadingLookup | null = null;

function lead(ast: Ast, ind: number): string {
  return leadingLookup ? leadingLookup(ast, ind) : "";
}

/** Precedence of a printed operator, so a looser child keeps its parentheses. */
function rootPrec(a: Ast): number | null {
  const h = head(a);
  if (!h || !isList(a)) return null;
  if (h === "Cons" && a.elems.length === 3) return 5;
  if (h === "?") return 8;
  if (h === "??") return 0;
  if (h === "|>") return 1;
  if (h === "or") return 2;
  if (h === "and") return 3;
  if (h === "not" && a.elems.length === 2 && head(a.elems[1]!) === "=") return 4;
  if (h === "-" && a.elems.length === 2) return 7;
  if (a.elems.length >= 3 && OP_PREC[h] !== undefined) return OP_PREC[h];
  return null;
}

function wrapOperand(parent: number, child: Ast, right: boolean, ind: number): string {
  const text = printExpr(child, ind);
  const cp = rootPrec(child);
  if (cp === null) return text;
  if (right ? cp <= parent : cp < parent) return `(${text})`;
  return text;
}

function encode(text: string): Uint8Array {
  // Latin-1: string-literal raw-show bytes (0–255) and trivia scanned the same
  // way round-trip as source bytes. Do not UTF-8-encode — that would turn a
  // lone 0xFF in a Str atom into a multi-byte sequence.
  return Buffer.from(text, "latin1");
}

export function print(ast: Ast): Uint8Array {
  return encode(printForm(ast, 0));
}

export function printAll(forms: Ast[]): Uint8Array {
  return printAllWithLeading(forms, null, "");
}

/**
 * Print forms with an optional leading-trivia lookup (and file-trailing text).
 * Used by the formatter; plain `printAll` passes a null lookup.
 */
export function printAllWithLeading(
  forms: Ast[],
  lookup: LeadingLookup | null,
  trailing: string,
): Uint8Array {
  const prev = leadingLookup;
  leadingLookup = lookup;
  try {
    const parts: string[] = [];
    for (let i = 0; i < forms.length; i++) {
      if (i > 0) {
        const tight = head(forms[i - 1]!) === "import" && head(forms[i]!) === "import";
        parts.push(tight ? "\n" : "\n\n");
      }
      parts.push(lead(forms[i]!, 0) + printForm(forms[i]!, 0));
    }
    let body = parts.join("");
    if (trailing) {
      if (body.length > 0 && !body.endsWith("\n")) body += "\n";
      body += trailing;
    }
    if (body.length === 0) return encode("");
    if (!body.endsWith("\n")) body += "\n";
    return encode(body);
  } finally {
    leadingLookup = prev;
  }
}

function printForm(ast: Ast, ind: number): string {
  if (head(ast) === "pub" && isList(ast)) {
    return "pub " + printForm(parenRest(ast), ind);
  }
  const h = head(ast);
  if (h === "defn" && isList(ast)) return printDefn(ast, ind);
  if (h === "defrec" && isList(ast)) return printRecord(ast, ind);
  if (h === "variant" && isList(ast)) return printVariant(ast, ind);
  if (h === "alias" && isList(ast)) return `alias ${printExpr(ast.elems[1]!, ind)} = ${printType(ast.elems[2]!)}`;
  if (h === "import" && isList(ast)) return printImport(ast);
  if (h === "extern" && isList(ast)) return printExtern(ast);
  if (h === "runtime" && isList(ast)) return printRuntime(ast);
  if (h === "test" && isList(ast)) return `test ${printAtom(ast.elems[1]!)} =${placed(ast.elems[2]!, ind + 2)}`;
  return printExpr(ast, ind);
}

function parenRest(ast: Ast & { tag: "list" }): Ast {
  return { tag: "list", kind: "paren", elems: ast.elems.slice(1), span: ast.span };
}

function printDefn(ast: Ast & { tag: "list" }, ind: number): string {
  const name = printDefnName(ast.elems[1]!);
  let i = 2;
  const params: string[] = [];
  while (i < ast.elems.length && txt(ast.elems[i]!) !== "->") {
    params.push(printParam(ast.elems[i]!));
    i++;
  }
  i++; // ->
  const ret = printType(ast.elems[i]!);
  i++;
  const bodies = ast.elems.slice(i);
  const sig = `let ${name}(${params.join(", ")}) -> ${ret}`;
  const asBlock =
    bodies.length !== 1 ||
    head(bodies[0]!) === "do" ||
    head(bodies[0]!) === "let";
  if (asBlock) {
    const wrapped: Ast & { tag: "list" } =
      bodies.length === 1 && head(bodies[0]!) === "do" && isList(bodies[0]!)
        ? bodies[0]
        : {
            tag: "list",
            kind: "paren",
            elems: [symDo(), ...bodies],
            span: ast.span,
          };
    return `${sig} ${printBlock(wrapped, ind)}`;
  }
  const body = bodies[0]!;
  const b = printExpr(body, ind + 2);
  return `${sig} =\n${pad(ind + 2)}${b}`;
}

function nameText(s: string): string {
  return RENAME[s] ?? s;
}

function printDefnName(a: Ast): string {
  if (a.tag === "sym") return nameText(txt(a)!);
  if (isList(a) && a.elems[0]?.tag === "sym") {
    if (a.elems.length === 1) return nameText(txt(a.elems[0])!);
    if (a.elems[1] && isList(a.elems[1], "bracket")) {
      const ps = a.elems[1].elems.map((e) => printAtom(e)).join(", ");
      return `${nameText(txt(a.elems[0])!)}[${ps}]`;
    }
  }
  return printAtom(a);
}

function printParam(a: Ast): string {
  if (!isList(a)) return printAtom(a);
  const name = txt(a.elems[0]!) ?? "";
  if (name === "param" && a.elems[1] && a.elems[2]) {
    return `${printPat(a.elems[1])}: ${printType(a.elems[2])}`;
  }
  const bare = nameText(name.endsWith(":") ? name.slice(0, -1) : name);
  const rest = a.elems.some((e) => txt(e) === "...");
  const ty = a.elems[1] ? printType(a.elems[1]) : "";
  return `${rest ? "..." : ""}${bare}: ${ty}`;
}

function printRecord(ast: Ast & { tag: "list" }, ind: number): string {
  const name = printDefnName(ast.elems[1]!);
  const fields = ast.elems.slice(2).map((f) => `${pad(ind + 2)}${printField(f)}`);
  return `record ${name} {\n${fields.join("\n")}\n${pad(ind)}}`;
}

function printField(a: Ast): string {
  if (!isList(a)) return printAtom(a);
  const name = txt(a.elems[0]!) ?? "";
  const bare = name.endsWith(":") ? name.slice(0, -1) : name;
  return `${bare}: ${printType(a.elems[1]!)}`;
}

function printVariant(ast: Ast & { tag: "list" }, ind: number): string {
  const name = printDefnName(ast.elems[1]!);
  const ctors = ast.elems.slice(2).map((c) => {
    const pre = lead(c, ind + 2);
    return `${pre}${pad(ind + 2)}| ${printCtor(c)}`;
  });
  return `type ${name} =\n${ctors.join("\n")}`;
}

function printCtor(a: Ast): string {
  if (a.tag === "sym") return txt(a)!;
  if (!isList(a)) return printAtom(a);
  const n = printAtom(a.elems[0]!);
  if (a.elems.length === 1) return n;
  return `${n}(${a.elems.slice(1).map((e) => printType(e)).join(", ")})`;
}

function printExtern(ast: Ast & { tag: "list" }): string {
  const name = printDefnName(ast.elems[1]!);
  const params: string[] = [];
  let i = 2;
  while (i < ast.elems.length && txt(ast.elems[i]!) !== "->") {
    params.push(printParam(ast.elems[i]!));
    i++;
  }
  const ret = printType(ast.elems[i + 1]!);
  return `extern ${name}(${params.join(", ")}) -> ${ret}`;
}

function printRuntime(ast: Ast & { tag: "list" }): string {
  return printExtern(ast).replace(/^extern /, "runtime ");
}

function printBlock(ast: Ast & { tag: "list" }, ind: number): string {
  const lines = ast.elems.slice(1).map((e) => {
    const pre = lead(e, ind + 2);
    return `${pre}${pad(ind + 2)}${printStmtBody(e, ind + 2)}`;
  });
  return `{\n${lines.join("\n")}\n${pad(ind)}}`;
}

function printStmtBody(a: Ast, ind: number): string {
  if (head(a) === "let") return printForm(a, ind);
  if (head(a) === "return" && a.tag === "list" && a.elems[1]) {
    return `return ${printExpr(a.elems[1], ind)}`;
  }
  if (head(a) === "defer" && a.tag === "list" && a.elems[1]) {
    return `defer ${printExpr(a.elems[1], ind)}`;
  }
  return printExpr(a, ind);
}

/** `(name [tparams])` — a declaration-style local binder, not a pattern. */
function isNameBinder(a: Ast): a is Ast & { tag: "list" } {
  return (
    isList(a, "paren") &&
    a.elems[0]?.tag === "sym" &&
    a.elems.length === 2 &&
    isList(a.elems[1]!, "bracket")
  );
}

function printLetBinding(binder: Ast, expr: Ast, ind: number): string {
  if (
    isNameBinder(binder) &&
    head(expr) === "fn" &&
    isList(expr) &&
    expr.elems[2] &&
    txt(expr.elems[2]!) === "->" &&
    isList(expr.elems[1]!, "paren") &&
    expr.elems[4]
  ) {
    const params = expr.elems[1] as Ast & { tag: "list" };
    const defnAst: Ast & { tag: "list" } = {
      tag: "list",
      kind: "paren",
      elems: [
        { tag: "sym", name: encode("defn"), span: expr.span },
        binder,
        ...params.elems,
        ...expr.elems.slice(2),
      ],
      span: expr.span,
    };
    return printDefn(defnAst, ind);
  }
  const binderText =
    binder.tag === "list"
      ? isNameBinder(binder)
        ? printDefnName(binder)
        : printPat(binder)
      : printAtom(binder);
  return `let ${binderText} =${placed(expr, ind + 2)}`;
}

function printExpr(a: Ast, ind: number): string {
  if (a.tag === "int") return a.value.toString();
  if (a.tag === "float") return formatFloat(a.value);
  if (a.tag === "bool") return a.value ? "true" : "false";
  if (a.tag === "str") return quoteStr(a.bytes);
  if (a.tag === "sym") return nameText(dec.decode(a.name));
  if (a.kind === "bracket") return `[${a.elems.map((e) => printExpr(e, ind)).join(", ")}]`;
  if (a.elems.length === 0) return "()";
  const h = txt(a.elems[0]!);
  if (h === "do") return printBlock(a, ind);
  if (h === "if") return printIf(a, ind);
  if (h === "cond") return printCond(a, ind);
  if (h === "when") return printWhen(a, ind);
  if (h === "match") return printMatch(a, ind);
  if (h === "mmatch") return printMultiMatch(a, ind);
  if (h === "fn") return printFn(a, ind);
  if (h === "pub") return "pub " + printForm({ tag: "list", kind: "paren", elems: a.elems.slice(1), span: a.span }, ind);
  if (h === "let") {
    if (a.elems.length === 3) return printLetBinding(a.elems[1]!, a.elems[2]!, ind);
    const binding: Ast = { tag: "list", kind: "paren", elems: [a.elems[0]!, a.elems[1]!, a.elems[2]!], span: a.span };
    return printBlock({ tag: "list", kind: "paren", elems: [symDo(), binding, ...a.elems.slice(3)], span: a.span }, ind);
  }
  if (h === "loop") return printLoop(a, ind);
  if (h === "while") return printWhile(a, ind);
  if (h === "char" && a.elems[1]?.tag === "int") return printChar(a.elems[1].value);
  if (h === "quote" && a.elems[1]) return `'${printAtom(a.elems[1])}`;
  if (h === "|>") return printOp(a, "|>", ind);
  if (h === "?") return printQues(a, ind);
  if (h === "??" && a.elems.length === 3) return printCoalesce(a, ind);
  if (h === "map-lit") return printMap(a, ind);
  if (h === "and" || h === "or") return printLogic(a, h === "and" ? "&&" : "||", ind);
  if (h === "not" && a.elems.length === 2 && head(a.elems[1]!) === "=") {
    const eq = a.elems[1] as Ast & { tag: "list" };
    return `${wrapOperand(4, eq.elems[1]!, false, ind)} != ${wrapOperand(4, eq.elems[2]!, true, ind)}`;
  }
  if (h === "project" && a.elems.length === 3) return printProject(a, ind);
  if (h === "tuple" && a.elems.length >= 3) {
    return `(${a.elems.slice(1).map((e) => printExpr(e, ind)).join(", ")})`;
  }
  if (h === "Cons" && a.elems.length === 3) return printCons(a, ind);
  if (h && OPS.has(h) && a.elems.length >= 3) return printOp(a, h, ind);
  if (h === "-") {
    if (a.elems.length === 2) return `-${wrapOperand(7, a.elems[1]!, true, ind)}`;
    if (a.elems.length === 3) {
      return `${wrapOperand(5, a.elems[1]!, false, ind)} - ${wrapOperand(5, a.elems[2]!, true, ind)}`;
    }
  }
  if (h || (a.elems[0] && a.elems[0].tag === "list")) return printCall(a, ind);
  return "()";
}

function laidOut(a: Ast): boolean {
  const h = head(a);
  return h === "if" || h === "match" || h === "cond" || h === "when" || h === "loop";
}

/** Print `a` inline, or on the next line at `ind`, when it has layout bars. */
function placed(a: Ast, ind: number): string {
  if (head(a) === "do") return ` ${printExpr(a, ind - 2)}`;
  if (laidOut(a)) return `\n${pad(ind)}${printExpr(a, ind)}`;
  const text = printExpr(a, ind);
  if (text.includes("\n")) return `\n${pad(ind)}${text}`;
  return ` ${text}`;
}

function printImport(ast: Ast & { tag: "list" }): string {
  const path = printAtom(ast.elems[1]!);
  const alias = ast.elems[2];
  if (alias?.tag === "sym") return `import ${path} as ${nameText(dec.decode(alias.name))}`;
  if (alias?.tag === "list") {
    const names = alias.elems.map((e) => printAtom(e)).join(", ");
    return `import ${path} (${names})`;
  }
  return `import ${path}`;
}

function printProject(a: Ast & { tag: "list" }, ind: number): string {
  return `${projectLeft(a.elems[1]!, ind)}.${printAtom(a.elems[2]!)}`;
}

function projectLeft(obj: Ast, ind: number): string {
  if (obj.tag !== "list" || head(obj) === "project") return printExpr(obj, ind);
  const h = head(obj);
  if (
    h === "if" ||
    h === "cond" ||
    h === "match" ||
    h === "and" ||
    h === "or" ||
    h === "|>" ||
    h === "?" ||
    h === "Cons" ||
    h === "-" ||
    (h !== null && OPS.has(h))
  ) {
    return `(${printExpr(obj, ind)})`;
  }
  return printExpr(obj, ind);
}

function printCons(a: Ast & { tag: "list" }, ind: number): string {
  return `${wrapOperand(5, a.elems[1]!, true, ind)} :: ${wrapOperand(5, a.elems[2]!, false, ind)}`;
}

function printQues(a: Ast & { tag: "list" }, ind: number): string {
  const operand = a.elems[1];
  if (!operand) return "?";
  return `${wrapPostfix(operand, ind)} ?`;
}

function wrapPostfix(operand: Ast, ind: number): string {
  const text = printExpr(operand, ind);
  const cp = rootPrec(operand);
  if (cp !== null && cp <= 8) return `(${text})`;
  return text;
}

function printCoalesce(a: Ast & { tag: "list" }, ind: number): string {
  return `${wrapOperand(0, a.elems[1]!, true, ind)} ?? ${wrapOperand(0, a.elems[2]!, false, ind)}`;
}

function printMap(a: Ast & { tag: "list" }, ind: number): string {
  const entries = a.elems.slice(1);
  if (entries.length === 0) return "{}";
  return `{${entries.map((e) => printMapEntry(e, ind)).join(", ")}}`;
}

function printMapEntry(e: Ast, ind: number): string {
  if (e.tag !== "list") return printExpr(e, ind);
  const h = txt(e.elems[0]!);
  if (h === "..." && e.elems[1]) return `...${printExpr(e.elems[1], ind)}`;
  if (h === "=>" && e.elems[1] && e.elems[2]) {
    return `${printExpr(e.elems[1], ind)} => ${printExpr(e.elems[2], ind)}`;
  }
  return printExpr(e, ind);
}

function printOp(a: Ast & { tag: "list" }, op: string, ind: number): string {
  const surface = op === "=" ? "==" : op;
  const prec = rootPrec(a) ?? 0;
  const args = a.elems.slice(1).map((e, i) => wrapOperand(prec, e, i > 0, ind));
  if (a.elems.slice(1).some(laidOut)) {
    return args.map((t, i) => (laidOut(a.elems[i + 1]!) ? `\n${pad(ind + 2)}${printExpr(a.elems[i + 1]!, ind + 2)}` : t)).join(` ${surface} `);
  }
  if (op === "<" || op === ">" || op === "<=" || op === ">=" || op === "=") return args.join(` ${surface} `);
  let acc = args[0]!;
  for (let i = 1; i < args.length; i++) acc = `${acc} ${surface} ${args[i]}`;
  return acc;
}

function printLogic(a: Ast & { tag: "list" }, op: string, ind: number): string {
  const prec = op === "&&" ? 3 : 2;
  return a.elems
    .slice(1)
    .map((e, i) => wrapOperand(prec, e, i > 0, ind))
    .join(` ${op} `);
}

function printCall(a: Ast & { tag: "list" }, ind: number): string {
  const callee = a.elems[0]!;
  // `String.length(s)` must not become `(String.length)(s)`.
  const f =
    callee.tag === "sym"
      ? printAtom(callee)
      : head(callee) === "project"
        ? printExpr(callee, ind)
        : `(${printExpr(callee, ind)})`;
  const raw = a.elems.slice(1);
  // Sym `None` stays bare (printAtom). A zero-arg upper call keeps `None()`
  // so negative fixtures that still spell the call form round-trip; the
  // formatter never rewrites a bare nullary *into* `None()` (AC7).
  const inline = formatCallArgs(raw, ind, false);
  if (!callNeedsHang(raw)) return `${f}(${inline})`;
  return `${f}(\n${formatCallArgs(raw, ind + 2, true)}\n${pad(ind)})`;
}

function callNeedsHang(raw: Ast[]): boolean {
  for (let i = 0; i < raw.length; i++) {
    const e = raw[i]!;
    if (txt(e) === "..." && raw[i + 1]) {
      if (laidOut(raw[i + 1]!) || printExpr(raw[i + 1]!, 0).includes("\n")) return true;
      i++;
      continue;
    }
    if (laidOut(e) || printExpr(e, 0).includes("\n")) return true;
  }
  return false;
}

function formatCallArgs(raw: Ast[], ind: number, hang: boolean): string {
  const parts: string[] = [];
  const pre = hang ? pad(ind) : "";
  const sep = hang ? ",\n" : ", ";
  for (let i = 0; i < raw.length; i++) {
    const e = raw[i]!;
    if (txt(e) === "..." && raw[i + 1]) {
      parts.push(`${pre}...${printExpr(raw[i + 1]!, ind)}`);
      i++;
      continue;
    }
    parts.push(`${pre}${txt(e) === "..." ? "..." : printExpr(e, ind)}`);
  }
  return parts.join(sep);
}

function arrowBody(body: Ast, ind: number): string {
  const text = printExpr(body, ind);
  const hang =
    text.includes("\n") ||
    head(body) === "if" ||
    head(body) === "match" ||
    head(body) === "loop" ||
    head(body) === "while" ||
    head(body) === "do";
  if (hang) return `\n${pad(ind)}${text}`;
  return ` ${text}`;
}

function isUnit(a: Ast): boolean {
  return a.tag === "list" && a.kind === "paren" && a.elems.length === 0;
}

/** Print `if` as `if` — never rewrite nested/heavy chains to `cond` (AC4).
 * Hang a multi-line or arm-bearing else (`match`/`cond`/…) so its arms keep
 * a legal indent; keep a simple nested `if` else on the same line. */
function printIf(a: Ast & { tag: "list" }, ind: number): string {
  const test = printExpr(a.elems[1]!, ind);
  const then = arrowBody(a.elems[2]!, ind + 2);
  const els = a.elems[3];
  if (!els || isUnit(els)) return `if (${test}) ->${then}`;
  const elseText = printExpr(els, ind);
  const elseHead = head(els);
  const hangElse =
    elseText.includes("\n") || (laidOut(els) && elseHead !== "if");
  if (hangElse) return `if (${test}) ->${then} |\n${pad(ind)}${elseText}`;
  return `if (${test}) ->${then} | ${elseText}`;
}

function printCond(a: Ast & { tag: "list" }, ind: number): string {
  const clauses = a.elems.slice(1);
  const lines: string[] = ["cond"];
  for (const c of clauses) {
    if (!isList(c)) continue;
    const test = c.elems[0]!;
    const body: Ast =
      c.elems.length === 2
        ? c.elems[1]!
        : { tag: "list", kind: "paren", elems: [symDo(), ...c.elems.slice(1)], span: c.span };
    const b = arrowBody(body, ind + 4);
    const pre = lead(c, ind + 2);
    if (txt(test) === "else") lines.push(`${pre}${pad(ind + 2)}| else ->${b}`);
    else lines.push(`${pre}${pad(ind + 2)}| ${printExpr(test, ind + 2)} ->${b}`);
  }
  return lines.join("\n");
}

function symDo(): Ast {
  return { tag: "sym", name: new TextEncoder().encode("do"), span: { start: 0, end: 0 } };
}

/** Keep a `when` head as `when` (no rewrite to `if`). Pattern-guard `when` is
 * printed via printPat; this covers a rare expression-shaped `(when …)` node. */
function printWhen(a: Ast & { tag: "list" }, ind: number): string {
  if (!a.elems[1]) return "when()";
  const test = a.elems[1];
  const rest = a.elems.slice(2);
  const body: Ast =
    rest.length === 1
      ? rest[0]!
      : { tag: "list", kind: "paren", elems: [symDo(), ...rest], span: a.span };
  return `when (${printExpr(test, ind)}) ->${arrowBody(body, ind + 2)}`;
}

function printMatch(a: Ast & { tag: "list" }, ind: number): string {
  const scrut = printExpr(a.elems[1]!, ind);
  const lines: string[] = [`match (${scrut})`];
  for (let i = 2; i + 1 < a.elems.length; i += 2) {
    const pat = a.elems[i]!;
    const pre = lead(pat, ind + 2);
    lines.push(
      `${pre}${pad(ind + 2)}| ${printPat(pat)} ->${arrowBody(a.elems[i + 1]!, ind + 4)}`,
    );
  }
  return lines.join("\n");
}

function printMultiMatch(a: Ast & { tag: "list" }, ind: number): string {
  const scruts = a.elems[1]!;
  const list =
    scruts.tag === "list" ? scruts.elems.map((e) => printExpr(e, ind)).join(", ") : printExpr(scruts, ind);
  const lines: string[] = [`match (${list})`];
  for (let i = 2; i + 1 < a.elems.length; i += 2) {
    const pat = a.elems[i]!;
    const pre = lead(pat, ind + 2);
    lines.push(
      `${pre}${pad(ind + 2)}| ${printMultiArm(pat)} ->${arrowBody(a.elems[i + 1]!, ind + 4)}`,
    );
  }
  return lines.join("\n");
}

function printMultiArm(a: Ast): string {
  if (a.tag === "list" && txt(a.elems[0]!) === "mguard" && a.elems[1] && a.elems[2]) {
    return `${printMultiArm(a.elems[1])} when ${printExpr(a.elems[2], 0)}`;
  }
  if (a.tag === "list" && txt(a.elems[0]!) === "mpat") {
    return `(${a.elems.slice(1).map(printPat).join(", ")})`;
  }
  return printPat(a);
}

function printPat(a: Ast): string {
  if (a.tag !== "list") return printAtom(a);
  if (a.kind === "bracket") return `[${a.elems.map(printPat).join(", ")}]`;
  if (a.elems.length === 0) return "()";
  if (txt(a.elems[0]!) === "Cons" && a.elems.length === 3) {
    const leftAst = a.elems[1]!;
    const left = printPat(leftAst);
    const right = printPat(a.elems[2]!);
    const wrapped = leftAst.tag === "list" && txt(leftAst.elems[0]!) === "Cons" ? `(${left})` : left;
    return `${wrapped} :: ${right}`;
  }
  if (a.elems.length === 1 && a.elems[0]!.tag === "sym") {
    const n = txt(a.elems[0]!)!;
    if (n[0]! >= "A" && n[0]! <= "Z") return n;
  }
  const h = txt(a.elems[0]!);
  if (h === "guard" && a.elems[1] && a.elems[2]) {
    return `${printPat(a.elems[1])} when ${printExpr(a.elems[2], 0)}`;
  }
  if (h === "recpat" && a.elems[1]) {
    const fields = a.elems.slice(2).map((e) => printAtom(e)).join(", ");
    return `${printAtom(a.elems[1])} { ${fields} }`;
  }
  if (h === "tuple" && a.elems.length >= 3) {
    return `(${a.elems.slice(1).map(printPat).join(", ")})`;
  }
  if (h === "project" && a.elems.length >= 3) {
    return printProject(a, 0);
  }
  if (h) return `${h}(${a.elems.slice(1).map(printPat).join(", ")})`;
  const callee = a.elems[0]!;
  if (callee.tag === "list" && txt(callee.elems[0]!) === "project") {
    return `${printProject(callee, 0)}(${a.elems.slice(1).map(printPat).join(", ")})`;
  }
  return printExpr(a, 0);
}

function printFnParam(p: Ast): string {
  if (p.tag === "sym") return printAtom(p);
  if (isList(p) && txt(p.elems[0]!) === "tuple") return printPat(p);
  if (isList(p)) return printParam(p);
  return printAtom(p);
}

function printFn(a: Ast & { tag: "list" }, ind: number): string {
  const params = isList(a.elems[1]!)
    ? a.elems[1].elems.map(printFnParam).join(", ")
    : "";
  const arrow = a.elems[2] && txt(a.elems[2]) === "->";
  const ret = arrow ? printType(a.elems[3]!) : null;
  const body = arrow ? a.elems[4]! : a.elems[2]!;
  const headStr = ret !== null ? `fn (${params}) -> ${ret}` : `fn (${params})`;
  if (head(body) === "do" && isList(body)) return `${headStr} ${printBlock(body, ind)}`;
  const b = printExpr(body, ind + 2);
  if (!b.includes("\n") && !laidOut(body)) return `${headStr} = ${b}`;
  return `${headStr} =\n${pad(ind + 2)}${b}`;
}

function printLoop(a: Ast & { tag: "list" }, ind: number): string {
  const binds = isList(a.elems[1]!)
    ? a.elems[1].elems.map((b) => (isList(b) ? `${printAtom(b.elems[0]!)} = ${printExpr(b.elems[1]!, ind)}` : printAtom(b)))
    : [];
  return `loop (${binds.join(", ")})\n${pad(ind + 2)}${printExpr(a.elems[2]!, ind + 2)}`;
}

function printWhile(a: Ast & { tag: "list" }, ind: number): string {
  if (!a.elems[1]) return "while (()) {}";
  const test = printExpr(a.elems[1], ind);
  const body = { tag: "list" as const, kind: "paren" as const, elems: [symDo(), ...a.elems.slice(2)], span: a.span };
  return `while (${test}) ${printBlock(body, ind)}`;
}

function printType(a: Ast): string {
  if (a.tag === "sym") return dec.decode(a.name);
  if (a.tag !== "list") return printAtom(a);
  if (a.elems.length === 0) return "()";
  const h = txt(a.elems[0]!);
  if (h === "Fn") {
    const arrow = a.elems.findIndex((e) => txt(e) === "->");
    const ps = a.elems.slice(1, arrow < 0 ? a.elems.length : arrow);
    const ret = arrow >= 0 ? printType(a.elems[arrow + 1]!) : "?";
    if (ps.length === 0) return `() -> ${ret}`;
    if (ps.length === 1) return `(${printType(ps[0]!)}) -> ${ret}`;
    return `(${ps.map(printType).join(", ")}) -> ${ret}`;
  }
  if (h === "product" && a.elems.length >= 3) {
    return a.elems
      .slice(1)
      .map((e) => {
        const p = printType(e);
        if (e.tag === "list" && txt(e.elems[0]!) === "Fn") return `(${p})`;
        return p;
      })
      .join(" * ");
  }
  if (h === "project" && a.elems.length >= 3) {
    return printProject(a as Ast & { tag: "list" }, 0);
  }
  // Type application. The constructor may itself be a project (`Task.Task Int`);
  // `txt` is null for a non-sym head — never stringify that as the word "null".
  const ctor = a.elems[0]!;
  const ctorText =
    ctor.tag === "sym"
      ? dec.decode(ctor.name)
      : ctor.tag === "list" && head(ctor) === "project"
        ? printProject(ctor as Ast & { tag: "list" }, 0)
        : printType(ctor);
  const args = a.elems.slice(1).map((e) => {
    const p = printType(e);
    if (e.tag === "list") return `(${p})`;
    return p;
  });
  if (args.length === 0) return ctorText;
  return `${ctorText} ${args.join(" ")}`;
}

const RENAME: Record<string, string> = {
  "status->exit-code": "status-exit-code",
  "block-terminated?": "block-terminated",
  "slot-store?": "slot-store",
  record: "scan-record",
  pub: "exported",
};

function printAtom(a: Ast): string {
  if (a.tag === "sym") {
    const s = dec.decode(a.name);
    return RENAME[s] ?? s;
  }
  if (a.tag === "str") return quoteStr(a.bytes);
  if (a.tag === "int") return a.value.toString();
  if (a.tag === "bool") return a.value ? "true" : "false";
  return printExpr(a, 0);
}

/** Canonical Char literal spelling (LANG-10); also used by `showValue`. */
export function printChar(n: bigint | number): string {
  const c = Number(n);
  if (c === 10) return `'\\n'`;
  if (c === 13) return `'\\r'`;
  if (c === 9) return `'\\t'`;
  if (c === 92) return `'\\\\'`;
  if (c === 39) return `'\\''`;
  if (c >= 32 && c < 127) return `'${String.fromCharCode(c)}'`;
  return `'\\u{${c.toString(16).toUpperCase()}}'`;
}

/**
 * Source-safe string spelling for the AST printer / `mn fmt`.
 * Escape `\n` `\r` `\t` so formatted files stay LF line-oriented and never
 * grow a raw CR (trivia rejects CR). Escape `\` and `"`; every other byte
 * (including invalid UTF-8) stays a literal latin1 code unit — same totality
 * story as value `show`, minus the three controls that break source layout.
 */
function quoteStr(bytes: Uint8Array): string {
  let s = '"';
  for (const b of bytes) {
    if (b === 0x0a) {
      s += "\\n";
      continue;
    }
    if (b === 0x0d) {
      s += "\\r";
      continue;
    }
    if (b === 0x09) {
      s += "\\t";
      continue;
    }
    if (b === 0x5c || b === 0x22) s += "\\";
    s += String.fromCharCode(b);
  }
  return s + '"';
}

function pad(n: number): string {
  return " ".repeat(n);
}
