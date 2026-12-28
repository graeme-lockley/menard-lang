import type { Ast } from "../reader/ast.ts";
import { nameEquals } from "../reader/ast.ts";
import type { Span } from "../reader/span.ts";
import {
  type Value,
  type Env,
  emptyEnv,
  envGet,
  envSet,
  vInt,
  vChar,
  vStr,
  vUnit,
  vBool,
  vVariant,
} from "./value.ts";
import {
  mapNew,
  mapSet,
  mapGet,
  mapHas,
  mapSize,
  mapKeys,
  sbNew,
  sbAppend,
  sbAppendByte,
  sbClear,
  sbToStr,
  sbTakeStr,
} from "../builtins/collections.ts";
import type { Host } from "../host/host.ts";
import { ExitSignal, type IoError, type SpawnError, type SpawnStatus } from "../host/host.ts";
import { showValue, equalValue, compareValue, dumpValue } from "./derive.ts";
import { canonicalFloat } from "./float-order.ts";
import {
  parseDecimal,
  isNan,
  isInfinite,
  toIntTrunc,
  floatSqrt,
  floatFloor,
  floatCeil,
  floatRound,
  floatTrunc,
} from "./float-ops.ts";
import { registerUserCtor } from "./ctor-tags.ts";
import { decodeSymBytes, specialFormOf, Sf } from "./resolve.ts";
import { accelFor, getAccel, runAccel, setAccel } from "./accel.ts";
import {
  TaskPark,
  taskSetDrivers,
  taskSetActiveStack,
  taskSpawn,
  taskSelf,
  taskSuspendForTest,
  taskResume,
  taskJoin,
  taskCancel,
  taskYield,
  taskWaitNew,
  taskWait,
  taskWaitUntil,
  taskSleepMs,
  taskJoinTimeout,
  taskMonoMs,
  taskNotify,
  taskNotifyAll,
  taskDictSet,
  taskDictGet,
  taskDeferEnter,
  taskDeferPush,
  taskDeferLeave,
  taskEnsureMain,
  taskRelease,
  taskStatus,
  taskCellRelease,
  taskCount,
} from "./task.ts";

export type PanicFrame = { path: string; span: Span };

export class PanicError extends Error {
  sitePath?: string;
  frames?: PanicFrame[];
  constructor(
    message: string,
    readonly span?: Span,
  ) {
    super(message);
    this.name = "PanicError";
  }
}

export type EvalResult =
  | { ok: true; value: Value; exitCode?: number; env: Env }
  | {
      ok: false;
      panic: { message: string; span?: Span; sitePath?: string; frames?: PanicFrame[] };
    };

/** File of the function currently executing, and the calls that reached it. */
let evalPath = "<input>";
let definePath = "<input>";
let panicCalls: PanicFrame[] = [];

function notePanic(err: PanicError): PanicError {
  if (err.sitePath === undefined) {
    err.sitePath = evalPath;
    err.frames = panicCalls.slice();
  }
  return err;
}

function symName(ast: Ast): string {
  if (ast.tag !== "sym") throw new PanicError("expected symbol", ast.span);
  return decodeSymBytes(ast.name);
}

/** Name of a symbol binder or a `(name [tparams])` declaration-style binder. */
function binderName(ast: Ast): string | null {
  if (ast.tag === "sym") return symName(ast);
  if (
    ast.tag === "list" &&
    ast.kind === "paren" &&
    ast.elems.length === 2 &&
    ast.elems[0]?.tag === "sym" &&
    ast.elems[1]?.tag === "list" &&
    ast.elems[1].kind === "bracket"
  ) {
    return symName(ast.elems[0]!);
  }
  return null;
}

export function evalProgram(
  forms: Ast[],
  host: Host,
  opts: { importBindings?: Map<string, Value>; path?: string; callMain?: boolean } = {},
): EvalResult {
  const env = emptyEnv();
  installBuiltins(env);
  taskEnsureMain();
  if (opts.importBindings) {
    for (const [k, v] of opts.importBindings) {
      envSet(env, k, v);
    }
  }
  const savedPath = evalPath;
  const savedDefine = definePath;
  const savedCalls = panicCalls;
  evalPath = opts.path ?? "<input>";
  definePath = evalPath;
  panicCalls = [];
  try {
    for (const f of forms) {
      defineTop(f, env);
    }
    let last: Value = vUnit();
    let e = env;
    for (const f of forms) {
      if (isTopDef(f)) continue;
      const binding = topLet(f);
      if (binding) {
        const v = evalExpr(binding.expr, e, host);
        // Bind on the module env functions closed over, not a child, so a
        // later `defn` can mention the name the way it mentions any other value.
        const binder = binderName(binding.binder);
        if (binder !== null) {
          envSet(env, binder, v);
        } else if (!matchPat(binding.binder, v, env)) {
          throw new PanicError("let pattern did not match", binding.binder.span);
        }
        e = env;
        last = v;
        continue;
      }
      last = evalExpr(f, e, host);
    }
    if (opts.callMain !== false) {
      const main = envGet(env, "main");
      if (main && main.tag === "fn") {
        last = applyFn(main, [], host, forms[forms.length - 1]?.span);
      }
    }
    return { ok: true, value: last, env };
  } catch (err) {
    if (err instanceof ExitSignal) {
      return { ok: true, value: vUnit(), exitCode: err.code, env };
    }
    if (err instanceof PanicError) {
      const noted = notePanic(err);
      return {
        ok: false,
        panic: {
          message: noted.message,
          span: noted.span,
          sitePath: noted.sitePath,
          frames: noted.frames,
        },
      };
    }
    throw err;
  } finally {
    evalPath = savedPath;
    definePath = savedDefine;
    panicCalls = savedCalls;
  }
}

/** `(let name expr)`, `(let (tuple …) expr)`, or `pub` of either, at module top. */
function topLet(ast: Ast): { binder: Ast; expr: Ast } | null {
  let form = ast;
  if (
    form.tag === "list" &&
    form.elems[0]?.tag === "sym" &&
    nameEquals(form.elems[0].name, "pub") &&
    form.elems.length >= 2
  ) {
    form = { tag: "list", kind: form.kind, elems: form.elems.slice(1), span: form.span };
  }
  if (
    form.tag !== "list" ||
    form.elems.length !== 3 ||
    form.elems[0]?.tag !== "sym" ||
    !nameEquals(form.elems[0].name, "let")
  ) {
    return null;
  }
  const binder = form.elems[1]!;
  if (
    binderName(binder) === null &&
    !(binder.tag === "list" && binder.elems[0]?.tag === "sym" && nameEquals(binder.elems[0].name, "tuple"))
  ) {
    return null;
  }
  return { binder, expr: form.elems[2]! };
}

function isTopDef(ast: Ast): boolean {
  if (ast.tag !== "list" || ast.elems.length === 0) return false;
  const h = ast.elems[0]!;
  if (h.tag !== "sym") return false;
  if (nameEquals(h.name, "pub") && ast.elems.length >= 2) {
    return isTopDef({
      tag: "list",
      kind: ast.kind,
      elems: ast.elems.slice(1),
      span: ast.span,
    });
  }
  return (
    nameEquals(h.name, "defn") ||
    nameEquals(h.name, "defrec") ||
    nameEquals(h.name, "variant") ||
    nameEquals(h.name, "alias") ||
    nameEquals(h.name, "extern") ||
    nameEquals(h.name, "runtime")
  );
}

const STRING_RUNTIME: Record<string, string> = {
  length: "str-byte-length",
  byte: "string-byte",
  slice: "string-slice",
  concat: "str-concat",
  "from-char": "char->str",
};

const CHAR_RUNTIME: Record<string, string> = {
  "to-code": "char-code",
  "from-code": "char-from-code",
};

const MAP_RUNTIME: Record<string, string> = {
  empty: "map-new",
  size: "map-size",
  keys: "map-keys",
};

const BUFFER_RUNTIME: Record<string, string> = {
  new: "sb-new",
  "append!": "sb-append!",
  "append-byte!": "sb-append-byte!",
  length: "sb-length",
  "clear!": "sb-clear!",
  "to-str": "sb-to-str",
  "take-str!": "sb-take-str!",
};

const FLOAT_RUNTIME: Record<string, string> = {
  "parse-decimal": "float-parse-decimal",
  "is-nan": "float-is-nan",
  "is-infinite": "float-is-infinite",
  "to-int-trunc": "float-to-int-trunc",
  sqrt: "float-sqrt",
  floor: "float-floor",
  ceil: "float-ceil",
  round: "float-round",
  trunc: "float-trunc",
};

function runtimeBuiltin(path: string, name: string): string | null {
  const p = path.startsWith("/") ? path : `/${path}`;
  if (p.endsWith("/stdlib/string.mnd")) return STRING_RUNTIME[name] ?? null;
  if (p.endsWith("/stdlib/char.mnd")) return CHAR_RUNTIME[name] ?? null;
  if (p.endsWith("/stdlib/map.mnd")) return MAP_RUNTIME[name] ?? null;
  if (p.endsWith("/stdlib/string-buffer.mnd")) return BUFFER_RUNTIME[name] ?? null;
  if (p.endsWith("/stdlib/float.mnd")) return FLOAT_RUNTIME[name] ?? null;
  return null;
}

/** C symbol on an `extern` line → the host builtin it wraps. */
const EXTERN_BUILTIN: Record<string, string> = {
  mn_exit: "exit",
  mn_arg_count: "arg-count",
  mn_arg: "arg",
  mn_getenv: "getenv",
  mn_write: "write",
  mn_read_file: "read-file",
  mn_read_line: "read-line",
  mn_write_file: "write-file",
  mn_exists: "exists",
  mn_rename: "rename",
  mn_isatty: "isatty",
  mn_mtime: "mtime",
  mn_cwd: "cwd",
  mn_ensure_dir: "ensure-dir",
  mn_list_dir: "list-dir",
  mn_realpath: "realpath",
  mn_now_ms: "now-ms",
  mn_mono_ms: "mn_mono_ms",
  mn_remove: "remove",
  mn_is_dir: "is-dir",
  mn_spawn: "spawn",
  mn_spawn_capture: "spawn-capture",
  mn_spawn_capture_timeout: "spawn-capture-timeout",
  mn_task_spawn: "mn_task_spawn",
  mn_task_self: "mn_task_self",
  mn_task_suspend_for_test: "mn_task_suspend_for_test",
  mn_task_resume: "mn_task_resume",
  mn_task_join: "mn_task_join",
  mn_task_join_timeout: "mn_task_join_timeout",
  mn_task_cancel: "mn_task_cancel",
  mn_task_yield: "mn_task_yield",
  mn_task_wait_new: "mn_task_wait_new",
  mn_task_wait: "mn_task_wait",
  mn_task_wait_until: "mn_task_wait_until",
  mn_task_sleep_ms: "mn_task_sleep_ms",
  mn_task_notify: "mn_task_notify",
  mn_task_notify_all: "mn_task_notify_all",
  mn_task_release: "mn_task_release",
  mn_task_status: "mn_task_status",
  mn_task_cell_release: "mn_task_cell_release",
  mn_task_count: "mn_task_count",
  mn_task_dict_set: "mn_task_dict_set",
  mn_task_dict_get: "mn_task_dict_get",
  mn_task_defer_enter: "mn_task_defer_enter",
  mn_task_defer_push: "mn_task_defer_push",
  mn_task_defer_leave: "mn_task_defer_leave",
  mn_tcp_listen: "mn_tcp_listen",
  mn_tcp_listen_host: "mn_tcp_listen_host",
  mn_tcp_accept: "mn_tcp_accept",
  mn_tcp_connect: "mn_tcp_connect",
  mn_tcp_read: "mn_tcp_read",
  mn_tcp_write: "mn_tcp_write",
  mn_tcp_close: "mn_tcp_close",
  mn_tcp_local_port: "mn_tcp_local_port",
  mn_udp_bind: "mn_udp_bind",
  mn_udp_send: "mn_udp_send",
  mn_udp_recv: "mn_udp_recv",
  mn_udp_close: "mn_udp_close",
  mn_tls_client: "mn_tls_client",
  mn_tls_server: "mn_tls_server",
  mn_tls_read: "mn_tls_read",
  mn_tls_write: "mn_tls_write",
  mn_tls_close: "mn_tls_close",
};

function defineTop(ast: Ast, env: Env): void {
  if (ast.tag !== "list" || ast.elems.length === 0) return;
  const hn = ast.elems[0]!;
  if (hn.tag !== "sym") return;
  if (nameEquals(hn.name, "pub") && ast.elems.length >= 2) {
    defineTop(
      { tag: "list", kind: ast.kind, elems: ast.elems.slice(1), span: ast.span },
      env,
    );
    return;
  }
  if (nameEquals(hn.name, "runtime")) {
    const namePart = ast.elems[1]!;
    const name =
      namePart.tag === "sym"
        ? symName(namePart)
        : namePart.tag === "list" && namePart.elems[0]?.tag === "sym"
          ? symName(namePart.elems[0])
          : "";
    const builtin = runtimeBuiltin(definePath, name);
    if (!builtin) {
      throw new PanicError(`runtime unbound in interpreter: ${name}`, ast.span);
    }
    envSet(env, name, { tag: "builtin", name: builtin });
    return;
  }
  if (nameEquals(hn.name, "extern")) {
    // The declared name is the C symbol (`mn_exists`). The interpreter
    // already has the operation under the Menard name (`exists`).
    // Polymorphic externs use `(name [a b…])` like defn.
    const namePart = ast.elems[1]!;
    const name =
      namePart.tag === "sym"
        ? symName(namePart)
        : namePart.tag === "list" && namePart.elems[0]?.tag === "sym"
          ? symName(namePart.elems[0])
          : "";
    if (!name) throw new PanicError("malformed extern", ast.span);
    const builtin = EXTERN_BUILTIN[name] ?? name;
    const existing = envGet(env, builtin);
    if (!existing) {
      throw new PanicError(`extern unbound in interpreter: ${name}`, ast.span);
    }
    envSet(env, name, existing);
    return;
  }
  if (nameEquals(hn.name, "defn")) {
    defineDefn(ast, env);
    return;
  }
  if (nameEquals(hn.name, "variant")) {
    for (let i = 2; i < ast.elems.length; i++) {
      const ce = ast.elems[i]!;
      if (ce.tag !== "list" || ce.elems.length < 1 || ce.elems[0]!.tag !== "sym") continue;
      const cname = symName(ce.elems[0]!);
      // Declaration-order tags (LANG-18); skip builtins inside registerUserCtor.
      registerUserCtor(cname);
      if (envGet(env, cname)) continue;
      const arity = ce.elems.length - 1;
      // LANG-07: a nullary constructor is the variant value itself.
      if (arity === 0) {
        envSet(env, cname, vVariant(cname));
        continue;
      }
      envSet(env, cname, {
        tag: "fn",
        params: Array.from({ length: arity }, (_, j) => `p${j}`),
        body: { __variant: cname, arity },
        env,
      });
    }
    return;
  }
  if (nameEquals(hn.name, "defrec")) {
    const namePart = ast.elems[1]!;
    const name =
      namePart.tag === "sym"
        ? symName(namePart)
        : namePart.tag === "list"
          ? symName(namePart.elems[0]!)
          : null;
    if (!name) return;
    // Tag-table parity with lower.mnd collect-defrec-decl (LANG-18).
    registerUserCtor(name);
    if (envGet(env, name)) return;
    const fieldNames: string[] = [];
    for (let i = 2; i < ast.elems.length; i++) {
      const fe = ast.elems[i]!;
      if (fe.tag !== "list" || fe.elems[0]?.tag !== "sym") continue;
      const raw = symName(fe.elems[0]);
      fieldNames.push(raw.endsWith(":") ? raw.slice(0, -1) : raw);
    }
    envSet(env, name, {
      tag: "fn",
      params: Array.from({ length: fieldNames.length }, (_, j) => `f${j}`),
      body: { __record: name, arity: fieldNames.length, fieldNames },
      env,
    });
  }
}

function defineDefn(ast: Ast & { tag: "list" }, env: Env): void {
  let name: string;
  let idx = 1;
  const namePart = ast.elems[1]!;
  if (namePart.tag === "sym") {
    name = symName(namePart);
    idx = 2;
  } else if (namePart.tag === "list") {
    name = symName(namePart.elems[0]!);
    idx = 2;
  } else {
    throw new PanicError("malformed defn", ast.span);
  }
  const params: string[] = [];
  while (idx < ast.elems.length) {
    const e = ast.elems[idx]!;
    if (e.tag === "sym" && nameEquals(e.name, "->")) {
      idx++;
      break;
    }
    if (e.tag === "list" && e.elems.length >= 1) {
      const pn = symName(e.elems[0]!);
      params.push(pn.endsWith(":") ? pn.slice(0, -1) : pn);
      idx++;
      continue;
    }
    break;
  }
  idx++;
  const body = ast.elems.slice(idx);
  const fn: Value & { tag: "fn" } = { tag: "fn", params, body, env, path: definePath, name };
  const accel = accelFor(definePath, name, params, body);
  if (accel) setAccel(fn, accel);
  envSet(env, name, fn);
}

type LoopCtx = { names: string[]; env: Env };

/**
 * Heap-allocated continuations. Menard recursion depth is bounded by this
 * stack (and memory), not by the JavaScript call stack (§3.5, §3.9).
 */
type Cont =
  | { tag: "seq"; forms: Ast[]; i: number; env: Env; loop: LoopCtx | null }
  | { tag: "defer-leave" }
  | { tag: "return" }
  | { tag: "if"; then: Ast; else_: Ast; env: Env; loop: LoopCtx | null }
  | { tag: "let"; binder: Ast; rest: Ast[]; env: Env; loop: LoopCtx | null }
  | {
      tag: "list";
      elems: Ast[];
      i: number;
      acc: Value[];
      env: Env;
      loop: LoopCtx | null;
    }
  | {
      tag: "tuple";
      elems: Ast[];
      i: number;
      acc: Value[];
      env: Env;
      loop: LoopCtx | null;
    }
  | {
      tag: "app";
      elems: Ast[];
      /** index of current arg being evaluated; -1 = evaluating callee (elems[0]) */
      i: number;
      callee: Value | null;
      argVals: Value[];
      env: Env;
      loop: LoopCtx | null;
      span?: Span;
    }
  | { tag: "set-ref"; valAst: Ast; env: Env; loop: LoopCtx | null; span?: Span }
  | { tag: "set-val"; ref: Value; span?: Span }
  | { tag: "match"; clauses: Ast[]; env: Env; loop: LoopCtx | null; span?: Span }
  | {
      tag: "match-guard";
      clauses: Ast[];
      index: number;
      env: Env;
      child: Env;
      loop: LoopCtx | null;
      span?: Span;
      scrut: Value;
    }
  | {
      tag: "loop-init";
      names: string[];
      inits: Ast[];
      i: number;
      child: Env;
      body: Ast;
      outer: Env;
    }
  | { tag: "loop-run"; names: string[]; child: Env; body: Ast }
  | {
      tag: "recur";
      argAsts: Ast[];
      i: number;
      vals: Value[];
      env: Env;
      loop: LoopCtx;
      span?: Span;
    }
  | { tag: "panic"; span?: Span }
  | { tag: "call"; callerPath: string; span: Span }
  | { tag: "project"; field: string | number; span?: Span }
  | { tag: "ques"; span?: Span }
  | { tag: "coalesce"; rhs: Ast; env: Env; loop: LoopCtx | null; span?: Span };

type Step =
  | { tag: "value"; value: Value }
  | { tag: "eval"; ast: Ast; env: Env; loop: LoopCtx | null };

function evalExpr(ast: Ast, env: Env, host: Host): Value {
  return drive(ast, env, null, [], host);
}

function applyFn(
  fn: Value & { tag: "fn" },
  args: Value[],
  host: Host,
  span?: Span,
): Value {
  const opened = openFn(fn, args, span);
  if (opened.tag === "value") return opened.value;
  const prev = evalPath;
  evalPath = fn.path ?? evalPath;
  try {
    return driveSequence(opened.forms, opened.env, null, host);
  } finally {
    evalPath = prev;
  }
}

function openFn(
  fn: Value & { tag: "fn" },
  args: Value[],
  span?: Span,
): { tag: "value"; value: Value } | { tag: "body"; forms: Ast[]; env: Env } {
  const body = fn.body as
    | Ast[]
    | { __variant: string; arity: number }
    | { __record: string; arity: number; fieldNames?: string[] };
  if (body && typeof body === "object" && !Array.isArray(body) && "__variant" in body) {
    if (args.length !== body.arity) {
      throw new PanicError(
        `arity mismatch: expected ${body.arity}, found ${args.length}`,
        span,
      );
    }
    return { tag: "value", value: vVariant(body.__variant, args) };
  }
  if (body && typeof body === "object" && !Array.isArray(body) && "__record" in body) {
    if (args.length !== body.arity) {
      throw new PanicError(
        `arity mismatch: expected ${body.arity}, found ${args.length}`,
        span,
      );
    }
    return {
      tag: "value",
      value: {
        tag: "record",
        name: body.__record,
        fields: args,
        fieldNames: body.fieldNames ?? [],
      },
    };
  }
  if (args.length !== fn.params.length) {
    throw new PanicError(
      `arity mismatch: expected ${fn.params.length}, found ${args.length}`,
      span,
    );
  }
  const child = emptyEnv(fn.env);
  for (let i = 0; i < fn.params.length; i++) {
    envSet(child, fn.params[i]!, args[i]!);
  }
  return { tag: "body", forms: body as Ast[], env: child };
}

function driveSequence(
  forms: Ast[],
  env: Env,
  loop: LoopCtx | null,
  host: Host,
): Value {
  if (forms.length === 0) return vUnit();
  const stack: Cont[] = [];
  if (forms.length > 1) {
    stack.push({ tag: "seq", forms, i: 0, env, loop });
  }
  return drive(forms[0]!, env, loop, stack, host);
}

function drive(
  start: Ast,
  startEnv: Env,
  startLoop: LoopCtx | null,
  stack: Cont[],
  host: Host,
): Value {
  return driveLoop(start, startEnv, startLoop, stack, host, null);
}

/** Resume a parked Cont stack with `resumeValue` as the value of the park point. */
function continueDrive(
  stackUnknown: unknown[],
  resumeValue: Value,
  host: Host,
): Value {
  const stack = stackUnknown as Cont[];
  return driveLoop(null, emptyEnv(), null, stack, host, resumeValue);
}

function driveLoop(
  start: Ast | null,
  startEnv: Env,
  startLoop: LoopCtx | null,
  stack: Cont[],
  host: Host,
  initialResult: Value | null,
): Value {
  let pending: Ast | null = start;
  let env = startEnv;
  let loop = startLoop;
  let result: Value = initialResult ?? vUnit();
  const prevStack = null;
  taskSetActiveStack(stack);

  try {
    /* If resuming after park, skip beginEval and feed result into Conts. */
    if (start === null && initialResult !== null) {
      for (;;) {
        if (stack.length === 0) return result;
        const c = stack.pop()!;
        const next = resume(c, result, stack, host);
        if (next.tag === "value") {
          result = next.value;
          continue;
        }
        pending = next.ast;
        env = next.env;
        loop = next.loop;
        break;
      }
    }

    for (;;) {
      if (pending !== null) {
        const ast = pending;
        pending = null;
        const step = beginEval(ast, env, loop, stack, host);
        if (step.tag === "value") {
          result = step.value;
        } else {
          pending = step.ast;
          env = step.env;
          loop = step.loop;
          continue;
        }
      }

      for (;;) {
        if (stack.length === 0) return result;
        const c = stack.pop()!;
        const next = resume(c, result, stack, host);
        if (next.tag === "value") {
          result = next.value;
          continue;
        }
        pending = next.ast;
        env = next.env;
        loop = next.loop;
        break;
      }
    }
  } catch (err) {
    if (err instanceof TaskPark) throw err;
    if (err instanceof PanicError) notePanic(err);
    throw err;
  } finally {
    taskSetActiveStack(prevStack);
  }
}

taskSetDrivers({
  continueDrive,
  applyThunk: (fn, host) => {
    if (fn.tag !== "fn") {
      throw new PanicError("mn_task_spawn: expected function");
    }
    return applyFn(fn, [], host);
  },
});

/** Pure operations only. A nested call made entirely of these, plus literals
 * and variables, finishes in one interpreter step. Anything impure or
 * unknown falls back to the trampoline, so side effects still run once. */
const FAST_BUILTIN = new Set([
  "+", "-", "*", "/", "%",
  "<", ">", "<=", ">=", "=",
  "deref",
  "str-byte", "string-byte", "str-byte-length", "str-slice", "string-slice",
]);

function pow2Host(n: bigint): bigint {
  let acc = 1n;
  if (n > 0n) {
    for (let i = 0n; i < n; i++) acc = BigInt.asIntN(63, acc * 2n);
  }
  return acc;
}

function evalFast(ast: Ast, env: Env, host: Host, impureOk: boolean): Value | null {
  switch (ast.tag) {
    case "int":
      return vInt(ast.value);
    case "bool":
      return vBool(ast.value);
    case "str":
      return vStr(ast.bytes);
    case "sym":
      return envGet(env, symName(ast)) ?? null;
    case "list": {
      if (ast.kind !== "paren" || ast.elems.length === 0) return null;
      const head = ast.elems[0]!;
      if (head.tag !== "sym") return null;
      if (specialFormOf(head.name) !== Sf.None) return null;
      const fn = envGet(env, symName(head));
      if (fn === undefined) return null;
      if (fn.tag === "fn") {
        const accel = getAccel(fn);
        if (accel) {
          if (!impureOk && accel.impure) return null;
          const args: Value[] = [];
          for (let i = 1; i < ast.elems.length; i++) {
            const v = evalFast(ast.elems[i]!, env, host, false);
            if (v === null) return null;
            args.push(v);
          }
          return runAccel(accel, args);
        }
        if (fn.name === "pow2" && ast.elems.length === 2) {
          const arg = evalFast(ast.elems[1]!, env, host, false);
          if (arg === null || arg.tag !== "int" || arg.value > 32n) return null;
          return vInt(pow2Host(arg.value));
        }
      }
      if (fn.tag !== "builtin") return null;
      if (!impureOk && !FAST_BUILTIN.has(fn.name)) return null;
      const args: Value[] = [];
      for (let i = 1; i < ast.elems.length; i++) {
        const v = evalFast(ast.elems[i]!, env, host, false);
        if (v === null) return null;
        args.push(v);
      }
      return applyBuiltin(fn.name, args, host, ast.span);
    }
    default:
      return null;
  }
}

function beginEval(
  ast: Ast,
  env: Env,
  loop: LoopCtx | null,
  stack: Cont[],
  host: Host,
): Step {
  switch (ast.tag) {
    case "int":
      return { tag: "value", value: vInt(ast.value) };
    case "float":
      return { tag: "value", value: { tag: "float", value: canonicalFloat(ast.value) } };
    case "bool":
      return { tag: "value", value: vBool(ast.value) };
    case "str":
      return { tag: "value", value: vStr(ast.bytes) };
    case "sym": {
      const n = symName(ast);
      const v = envGet(env, n);
      if (!v) throw new PanicError(`unbound variable ${n}`, ast.span);
      return { tag: "value", value: v };
    }
    case "list": {
      if (ast.kind === "bracket") {
        if (ast.elems.length === 0) {
          return { tag: "value", value: { tag: "list", elems: [] } };
        }
        stack.push({
          tag: "list",
          elems: ast.elems,
          i: 0,
          acc: [],
          env,
          loop,
        });
        return { tag: "eval", ast: ast.elems[0]!, env, loop };
      }
      if (ast.elems.length === 0) return { tag: "value", value: vUnit() };
      const head = ast.elems[0]!;
      if (head.tag === "sym") {
        switch (specialFormOf(head.name)) {
          case Sf.If: {
            stack.push({
              tag: "if",
              then: ast.elems[2]!,
              else_: ast.elems[3]!,
              env,
              loop,
            });
            return { tag: "eval", ast: ast.elems[1]!, env, loop };
          }
          case Sf.Let: {
            const binder = ast.elems[1]!;
            const recEnv = emptyEnv(env);
            stack.push({
              tag: "let",
              binder,
              rest: ast.elems.length > 3 ? ast.elems.slice(3) : EMPTY_AST,
              env: recEnv,
              loop,
            });
            return { tag: "eval", ast: ast.elems[2]!, env: recEnv, loop };
          }
          case Sf.Do: {
            const forms = ast.elems.slice(1);
            taskDeferEnter();
            stack.push({ tag: "defer-leave" });
            if (forms.length === 0) return { tag: "value", value: vUnit() };
            if (forms.length > 1) {
              stack.push({ tag: "seq", forms, i: 0, env, loop });
            }
            return { tag: "eval", ast: forms[0]!, env, loop };
          }
          case Sf.Defer: {
            const body = ast.elems[1];
            if (!body) return { tag: "value", value: vUnit() };
            const clo: Value = {
              tag: "fn",
              params: [],
              body: [body],
              env,
              path: "",
              name: "",
            };
            taskDeferPush(clo);
            return { tag: "value", value: vUnit() };
          }
          case Sf.Loop:
            return beginLoop(ast, env, stack);
          case Sf.Recur: {
            if (!loop) throw new PanicError("recur outside loop", ast.span);
            const argAsts = ast.elems.slice(1);
            if (argAsts.length === 0) {
              return restartLoop(stack, [], host, ast.span);
            }
            stack.push({
              tag: "recur",
              argAsts,
              i: 0,
              vals: [],
              env,
              loop,
              span: ast.span,
            });
            return { tag: "eval", ast: argAsts[0]!, env, loop };
          }
          case Sf.Panic: {
            if (ast.elems[1] === undefined) {
              throw new PanicError("panic", ast.span);
            }
            stack.push({ tag: "panic", span: ast.span });
            return { tag: "eval", ast: ast.elems[1]!, env, loop };
          }
          case Sf.Return:
            if (ast.elems[1]) {
              stack.push({ tag: "return" });
              return { tag: "eval", ast: ast.elems[1]!, env, loop };
            }
            return unwindReturn(stack, vUnit(), host);
          case Sf.Match: {
            stack.push({
              tag: "match",
              clauses: ast.elems.slice(2),
              env,
              loop,
              span: ast.span,
            });
            return { tag: "eval", ast: ast.elems[1]!, env, loop };
          }
          case Sf.Fn:
            return { tag: "value", value: evalLambda(ast, env) };
          case Sf.Quote:
            return { tag: "value", value: quoteValue(ast.elems[1] ?? ast) };
          case Sf.Char: {
            const n = ast.elems[1];
            if (!n || n.tag !== "int") throw new PanicError("char literal", ast.span);
            return { tag: "value", value: vChar(n.value) };
          }
          case Sf.Project: {
            const field = ast.elems[2];
            if (!ast.elems[1] || (field?.tag !== "sym" && field?.tag !== "int")) {
              throw new PanicError("project expects a value and a field", ast.span);
            }
            const key =
              field.tag === "int" ? Number(field.value) : symName(field);
            stack.push({ tag: "project", field: key, span: ast.span });
            return { tag: "eval", ast: ast.elems[1], env, loop };
          }
          case Sf.Ques: {
            if (!ast.elems[1] || ast.elems.length !== 2) {
              throw new PanicError("? expects a Maybe or Result", ast.span);
            }
            stack.push({ tag: "ques", span: ast.span });
            return { tag: "eval", ast: ast.elems[1], env, loop };
          }
          case Sf.Coalesce: {
            if (!ast.elems[1] || !ast.elems[2] || ast.elems.length !== 3) {
              throw new PanicError("?? expects a Maybe or Result and a default", ast.span);
            }
            stack.push({
              tag: "coalesce",
              rhs: ast.elems[2],
              env,
              loop,
              span: ast.span,
            });
            return { tag: "eval", ast: ast.elems[1], env, loop };
          }
          case Sf.Tuple: {
            const elems = ast.elems.slice(1);
            if (elems.length < 2) {
              throw new PanicError("tuple requires at least two elements", ast.span);
            }
            stack.push({
              tag: "tuple",
              elems,
              i: 0,
              acc: [],
              env,
              loop,
            });
            return { tag: "eval", ast: elems[0]!, env, loop };
          }
          case Sf.Set: {
            const slot = evalFast(ast.elems[1]!, env, host, false);
            if (slot !== null && slot.tag === "ref") {
              const val = evalFast(ast.elems[2]!, env, host, false);
              if (val !== null) {
                slot.cell.value = val;
                return { tag: "value", value: vUnit() };
              }
            }
            stack.push({
              tag: "set-ref",
              valAst: ast.elems[2]!,
              env,
              loop,
              span: ast.span,
            });
            return { tag: "eval", ast: ast.elems[1]!, env, loop };
          }
          case Sf.Decl:
            return { tag: "value", value: vUnit() };
          default:
            break;
        }
      }
      const fast = evalFast(ast, env, host, true);
      if (fast !== null) return { tag: "value", value: fast };
      stack.push({
        tag: "app",
        elems: ast.elems,
        i: -1,
        callee: null,
        argVals: [],
        env,
        loop,
        span: ast.span,
      });
      return { tag: "eval", ast: head, env, loop };
    }
  }
}

const EMPTY_AST: Ast[] = [];

function beginLoop(ast: Ast & { tag: "list" }, env: Env, stack: Cont[]): Step {
  const bindings = ast.elems[1]!;
  const body = ast.elems[2]!;
  const child = emptyEnv(env);
  const names: string[] = [];
  const inits: Ast[] = [];
  if (bindings.tag === "list") {
    for (const b of bindings.elems) {
      if (b.tag === "list" && b.elems.length >= 2) {
        names.push(symName(b.elems[0]!));
        inits.push(b.elems[1]!);
      }
    }
  }
  if (inits.length === 0) {
    stack.push({ tag: "loop-run", names, child, body });
    return {
      tag: "eval",
      ast: body,
      env: child,
      loop: { names, env: child },
    };
  }
  stack.push({
    tag: "loop-init",
    names,
    inits,
    i: 0,
    child,
    body,
    outer: env,
  });
  return { tag: "eval", ast: inits[0]!, env, loop: null };
}

function projectField(value: Value, field: string | number, span?: Span): Value {
  if (typeof field === "number") {
    if (value.tag !== "tuple") {
      throw new PanicError(`cannot project ${field} from ${value.tag}`, span);
    }
    if (field < 1 || field > value.fields.length) {
      throw new PanicError(`tuple index ${field} out of range`, span);
    }
    return value.fields[field - 1]!;
  }
  if (value.tag === "module") {
    const found = value.exports.get(field);
    if (!found) throw new PanicError(`unknown export ${field}`, span);
    return found;
  }
  if (value.tag === "record") {
    const i = value.fieldNames.indexOf(field);
    if (i < 0) throw new PanicError(`unknown field ${field}`, span);
    return value.fields[i]!;
  }
  throw new PanicError(`cannot project ${field} from ${value.tag}`, span);
}

function resume(c: Cont, value: Value, stack: Cont[], host: Host): Step {
  switch (c.tag) {
    case "project":
      return { tag: "value", value: projectField(value, c.field, c.span) };
    case "ques": {
      if (value.tag === "variant") {
        if (value.ctor === "Some" || value.ctor === "Ok") {
          return { tag: "value", value: value.payloads[0] ?? vUnit() };
        }
        if (value.ctor === "None" || value.ctor === "Err") {
          return unwindReturn(stack, value, host);
        }
      }
      throw new PanicError("? expects a Maybe or Result", c.span);
    }
    case "coalesce": {
      if (value.tag === "variant") {
        if (value.ctor === "Some" || value.ctor === "Ok") {
          return { tag: "value", value: value.payloads[0] ?? vUnit() };
        }
        if (value.ctor === "None" || value.ctor === "Err") {
          return { tag: "eval", ast: c.rhs, env: c.env, loop: c.loop };
        }
      }
      throw new PanicError("?? expects a Maybe or Result", c.span);
    }
    case "defer-leave":
      taskDeferLeave(host);
      return { tag: "value", value };
    case "return":
      return unwindReturn(stack, value, host);
    case "seq": {
      // Finished forms[c.i]. Binding-style (let x e) extends the sequence env.
      let e = c.env;
      const finished = c.forms[c.i]!;
      if (
        finished.tag === "list" &&
        finished.elems[0]?.tag === "sym" &&
        specialFormOf(finished.elems[0].name) === Sf.Let &&
        finished.elems.length === 3
      ) {
        const child = emptyEnv(e);
        const binder = finished.elems[1]!;
        const bound = binderName(binder);
        if (bound !== null) {
          envSet(child, bound, value);
        } else if (!matchPat(binder, value, child)) {
          throw new PanicError("let pattern did not match", binder.span);
        }
        e = child;
      }
      const nextI = c.i + 1;
      if (nextI >= c.forms.length) return { tag: "value", value };
      if (nextI + 1 < c.forms.length) {
        stack.push({ tag: "seq", forms: c.forms, i: nextI, env: e, loop: c.loop });
      }
      return {
        tag: "eval",
        ast: c.forms[nextI]!,
        env: e,
        loop: c.loop,
      };
    }
    case "if": {
      if (value.tag !== "bool") throw new PanicError("if test not Bool");
      return {
        tag: "eval",
        ast: value.value ? c.then : c.else_,
        env: c.env,
        loop: c.loop,
      };
    }
    case "let": {
      const bound = binderName(c.binder);
      if (bound !== null) {
        envSet(c.env, bound, value);
      } else if (!matchPat(c.binder, value, c.env)) {
        throw new PanicError("let pattern did not match", c.binder.span);
      }
      if (c.rest.length === 0) return { tag: "value", value };
      if (c.rest.length === 1) {
        return { tag: "eval", ast: c.rest[0]!, env: c.env, loop: c.loop };
      }
      stack.push({ tag: "seq", forms: c.rest, i: 0, env: c.env, loop: c.loop });
      return { tag: "eval", ast: c.rest[0]!, env: c.env, loop: c.loop };
    }
    case "list": {
      const acc = c.acc;
      acc.push(value);
      const nextI = c.i + 1;
      if (nextI >= c.elems.length) {
        return { tag: "value", value: { tag: "list", elems: acc } };
      }
      stack.push({ ...c, i: nextI, acc });
      return { tag: "eval", ast: c.elems[nextI]!, env: c.env, loop: c.loop };
    }
    case "tuple": {
      const acc = c.acc;
      acc.push(value);
      const nextI = c.i + 1;
      if (nextI >= c.elems.length) {
        return { tag: "value", value: { tag: "tuple", fields: acc } };
      }
      stack.push({ ...c, i: nextI, acc });
      return { tag: "eval", ast: c.elems[nextI]!, env: c.env, loop: c.loop };
    }
    case "app": {
      if (c.i === -1) {
        // just got callee; args are elems[1..]
        if (c.elems.length <= 1) {
          return applyNow(value, [], host, c.span, stack, c.loop);
        }
        stack.push({
          tag: "app",
          elems: c.elems,
          i: 1,
          callee: value,
          argVals: [],
          env: c.env,
          loop: c.loop,
          span: c.span,
        });
        return { tag: "eval", ast: c.elems[1]!, env: c.env, loop: c.loop };
      }
      const argVals = c.argVals;
      argVals.push(value);
      const nextI = c.i + 1;
      if (nextI >= c.elems.length) {
        return applyNow(c.callee!, argVals, host, c.span, stack, c.loop);
      }
      stack.push({ ...c, i: nextI, argVals });
      return { tag: "eval", ast: c.elems[nextI]!, env: c.env, loop: c.loop };
    }
    case "set-ref": {
      stack.push({ tag: "set-val", ref: value, span: c.span });
      return { tag: "eval", ast: c.valAst, env: c.env, loop: c.loop };
    }
    case "set-val": {
      if (c.ref.tag !== "ref") throw new PanicError("set! on non-ref", c.span);
      c.ref.cell.value = value;
      return { tag: "value", value: vUnit() };
    }
    case "match":
      return takeMatch(c.clauses, 0, value, c.env, c.loop, c.span, stack);
    case "match-guard": {
      if (value.tag !== "bool") throw new PanicError("match guard not Bool", c.span);
      if (value.value) {
        return { tag: "eval", ast: c.clauses[c.index + 1]!, env: c.child, loop: c.loop };
      }
      return takeMatch(c.clauses, c.index + 2, c.scrut, c.env, c.loop, c.span, stack);
    }
    case "loop-init": {
      envSet(c.child, c.names[c.i]!, value);
      const nextI = c.i + 1;
      if (nextI >= c.inits.length) {
        stack.push({
          tag: "loop-run",
          names: c.names,
          child: c.child,
          body: c.body,
        });
        return {
          tag: "eval",
          ast: c.body,
          env: c.child,
          loop: { names: c.names, env: c.child },
        };
      }
      stack.push({ ...c, i: nextI });
      return { tag: "eval", ast: c.inits[nextI]!, env: c.outer, loop: null };
    }
    case "loop-run":
      return { tag: "value", value };
    case "recur": {
      const vals = c.vals;
      vals.push(value);
      const nextI = c.i + 1;
      if (nextI < c.argAsts.length) {
        stack.push({ ...c, i: nextI, vals });
        return {
          tag: "eval",
          ast: c.argAsts[nextI]!,
          env: c.env,
          loop: c.loop,
        };
      }
      return restartLoop(stack, vals, host, c.span);
    }
    case "panic":
      throw new PanicError(valueToPanicMsg(value), c.span);
    case "call":
      if (panicCalls.length > 0) panicCalls.pop();
      evalPath = c.callerPath;
      return { tag: "value", value };
  }
}

function applyNow(
  callee: Value,
  args: Value[],
  host: Host,
  span: Span | undefined,
  stack: Cont[],
  loop: LoopCtx | null,
): Step {
  if (callee.tag === "builtin") {
    return { tag: "value", value: applyBuiltin(callee.name, args, host, span) };
  }
  if (callee.tag === "fn") {
    const accel = getAccel(callee);
    if (accel) {
      const fast = runAccel(accel, args);
      if (fast !== null) return { tag: "value", value: fast };
    }
  }
  if (callee.tag !== "fn") {
    throw new PanicError("attempted to call non-function", span);
  }
  const opened = openFn(callee, args, span);
  if (opened.tag === "value") return opened;
  const forms = opened.forms;
  if (forms.length === 0) return { tag: "value", value: vUnit() };
  const callSpan = span ?? { start: 0, end: 0 };
  panicCalls.push({ path: evalPath, span: callSpan });
  stack.push({ tag: "call", callerPath: evalPath, span: callSpan });
  evalPath = callee.path ?? evalPath;
  if (forms.length > 1) {
    stack.push({ tag: "seq", forms, i: 0, env: opened.env, loop });
  }
  return { tag: "eval", ast: forms[0]!, env: opened.env, loop };
}

/** `return` unwinds every enclosing continuation to this function's `call`
 * (or the empty stack for the synchronous `applyFn` driver), running each
 * exited `defer` scope in LIFO order on the way out. */
function unwindReturn(stack: Cont[], value: Value, host: Host): Step {
  while (stack.length > 0) {
    const top = stack.pop()!;
    if (top.tag === "defer-leave") {
      taskDeferLeave(host);
      continue;
    }
    if (top.tag === "call") {
      if (panicCalls.length > 0) panicCalls.pop();
      evalPath = top.callerPath;
      return { tag: "value", value };
    }
  }
  return { tag: "value", value };
}

function restartLoop(stack: Cont[], args: Value[], host: Host, span?: Span): Step {
  while (stack.length > 0) {
    const top = stack[stack.length - 1]!;
    if (top.tag === "loop-run") break;
    stack.pop();
    if (top.tag === "defer-leave") {
      taskDeferLeave(host);
      continue;
    }
    if (top.tag === "call") {
      if (panicCalls.length > 0) panicCalls.pop();
      evalPath = top.callerPath;
    }
  }
  const top = stack[stack.length - 1];
  if (!top || top.tag !== "loop-run") {
    throw new PanicError("recur outside loop", span);
  }
  for (let i = 0; i < top.names.length; i++) {
    envSet(top.child, top.names[i]!, args[i] ?? vUnit());
  }
  return {
    tag: "eval",
    ast: top.body,
    env: top.child,
    loop: { names: top.names, env: top.child },
  };
}

function valueToPanicMsg(v: Value): string {
  if (v.tag === "str") return new TextDecoder().decode(v.bytes);
  return showValue(v);
}

function evalLambda(ast: Ast & { tag: "list" }, env: Env): Value {
  const paramsAst = ast.elems[1]!;
  let bodyAst: Ast;
  if (
    ast.elems.length >= 5 &&
    ast.elems[2]?.tag === "sym" &&
    nameEquals(ast.elems[2].name, "->")
  ) {
    bodyAst = ast.elems[4]!;
  } else {
    bodyAst = ast.elems[2]!;
  }
  const params: string[] = [];
  if (paramsAst.tag === "list") {
    for (const p of paramsAst.elems) {
      if (p.tag === "sym") {
        params.push(symName(p));
        continue;
      }
      if (p.tag === "list" && p.elems[0]?.tag === "sym") {
        const pn = decodeSymBytes(p.elems[0].name);
        params.push(pn.endsWith(":") ? pn.slice(0, -1) : pn);
        continue;
      }
      throw new PanicError("malformed fn parameter", p.span);
    }
  }
  return {
    tag: "fn",
    params,
    body: [bodyAst],
    env,
    path: evalPath,
  };
}

function patternOf(pat: Ast): { pat: Ast; guard: Ast | null } {
  if (
    pat.tag === "list" &&
    pat.elems[0]?.tag === "sym" &&
    nameEquals(pat.elems[0].name, "guard") &&
    pat.elems[1] &&
    pat.elems[2]
  ) {
    return { pat: pat.elems[1], guard: pat.elems[2] };
  }
  return { pat, guard: null };
}

function takeMatch(
  clauses: Ast[],
  index: number,
  scrut: Value,
  env: Env,
  loop: LoopCtx | null,
  span: Span | undefined,
  stack: Cont[],
): Step {
  for (let i = index; i + 1 < clauses.length; i += 2) {
    const clause = patternOf(clauses[i]!);
    const child = emptyEnv(env);
    if (!matchPat(clause.pat, scrut, child)) continue;
    if (clause.guard) {
      stack.push({
        tag: "match-guard",
        clauses,
        index: i,
        env,
        child,
        loop,
        span,
        scrut,
      });
      return { tag: "eval", ast: clause.guard, env: child, loop };
    }
    return { tag: "eval", ast: clauses[i + 1]!, env: child, loop };
  }
  throw new PanicError("match: no clause matched", span);
}

/** `Alias.Ctor` / `Alias.Ctor(args…)` → bare constructor name for matching. */
function projectCtorName(ast: Ast): string | null {
  if (ast.tag !== "list" || ast.elems.length < 3) return null;
  if (ast.elems[0]!.tag !== "sym" || symName(ast.elems[0]!) !== "project") return null;
  const field = ast.elems[2]!;
  return field.tag === "sym" ? symName(field) : null;
}

function matchPat(pat: Ast, v: Value, env: Env): boolean {
  if (pat.tag === "sym") {
    const n = symName(pat);
    if (n === "_") return true;
    // Uppercase bare name: nullary constructor pattern (LANG-07). Do not
    // fall through to a variable binding — `Nil`/`None` are not locals.
    const c0 = n.charCodeAt(0);
    if (c0 >= 65 && c0 <= 90) {
      return v.tag === "variant" && v.ctor === n && v.payloads.length === 0;
    }
    envSet(env, n, v);
    return true;
  }
  if (pat.tag === "int") return v.tag === "int" && v.value === pat.value;
  if (pat.tag === "str") {
    return (
      v.tag === "str" &&
      v.bytes.length === pat.bytes.length &&
      v.bytes.every((b, i) => b === pat.bytes[i])
    );
  }
  if (pat.tag === "bool") return v.tag === "bool" && v.value === pat.value;
  if (
    pat.tag === "list" &&
    pat.elems.length === 2 &&
    pat.elems[0]!.tag === "sym" &&
    symName(pat.elems[0]!) === "char" &&
    pat.elems[1]!.tag === "int"
  ) {
    return v.tag === "char" && v.value === Number(pat.elems[1]!.value);
  }
  // Nullary `Alias.Ctor` pattern is a bare project form.
  if (pat.tag === "list" && pat.elems[0]?.tag === "sym" && symName(pat.elems[0]) === "project") {
    const cn = projectCtorName(pat);
    return cn !== null && v.tag === "variant" && v.ctor === cn && v.payloads.length === 0;
  }
  // `Alias.Ctor(args…)` — head is a project form.
  if (pat.tag === "list" && pat.elems.length >= 1 && pat.elems[0]!.tag === "list") {
    const cn = projectCtorName(pat.elems[0]!);
    if (cn !== null) {
      if (v.tag === "variant" && v.ctor === cn) {
        if (v.payloads.length !== pat.elems.length - 1) return false;
        for (let i = 0; i < v.payloads.length; i++) {
          if (!matchPat(pat.elems[i + 1]!, v.payloads[i]!, env)) return false;
        }
        return true;
      }
      return false;
    }
  }
  if (pat.tag === "list" && pat.elems.length >= 1 && pat.elems[0]!.tag === "sym") {
    const cn = symName(pat.elems[0]!);
    if (cn === "recpat" && v.tag === "record" && pat.elems[1]?.tag === "sym") {
      if (v.name !== symName(pat.elems[1])) return false;
      for (const f of pat.elems.slice(2)) {
        if (f.tag !== "sym") return false;
        const fname = symName(f);
        const i = v.fieldNames.indexOf(fname);
        if (i < 0) return false;
        envSet(env, fname, v.fields[i]!);
      }
      return true;
    }
    if (cn === "tuple") {
      if (v.tag !== "tuple") return false;
      const elems = pat.elems.slice(1);
      if (elems.length !== v.fields.length) return false;
      for (let i = 0; i < elems.length; i++) {
        if (!matchPat(elems[i]!, v.fields[i]!, env)) return false;
      }
      return true;
    }
    if (v.tag === "variant" && v.ctor === cn) {
      if (v.payloads.length !== pat.elems.length - 1) return false;
      for (let i = 0; i < v.payloads.length; i++) {
        if (!matchPat(pat.elems[i + 1]!, v.payloads[i]!, env)) return false;
      }
      return true;
    }
    if (v.tag === "record" && v.name === cn) {
      if (v.fields.length !== pat.elems.length - 1) return false;
      for (let i = 0; i < v.fields.length; i++) {
        if (!matchPat(pat.elems[i + 1]!, v.fields[i]!, env)) return false;
      }
      return true;
    }
  }
  return false;
}

function quoteValue(ast: Ast): Value {
  switch (ast.tag) {
    case "int":
      return vInt(ast.value);
    case "float":
      return { tag: "float", value: canonicalFloat(ast.value) };
    case "bool":
      return vBool(ast.value);
    case "str":
      return vStr(ast.bytes);
    case "sym":
      return { tag: "sym", name: ast.name };
    case "list":
      return { tag: "list", elems: ast.elems.map(quoteValue) };
  }
}

function installBuiltins(env: Env): void {
  const names = [
    "+", "-", "*", "/", "%", "<", ">", "<=", ">=",
    "f+", "f-", "f*", "f/", "f<", "f<=", "f>", "f>=",
    "show", "print", "println", "=", "compare", "dump",
    "ref", "deref",
    "map-new", "map-set", "map-get", "map-has", "map-keys",
    "Some", "Ok", "Err", "Cons",
    "exit", "arg-count", "arg", "write", "read-file", "read-line", "write-file",
    "getenv", "exists", "rename",
    "isatty", "mtime", "cwd", "ensure-dir", "list-dir", "realpath", "now-ms", "remove", "is-dir",
    "spawn", "spawn-capture", "spawn-capture-timeout",
    "mn_task_spawn", "mn_task_self", "mn_task_suspend_for_test",
    "mn_task_resume", "mn_task_join", "mn_task_cancel",
    "mn_task_yield", "mn_task_wait_new", "mn_task_wait", "mn_task_wait_until", "mn_task_sleep_ms",
    "mn_task_join_timeout", "mn_mono_ms",
    "mn_task_notify", "mn_task_notify_all",
    "mn_task_release", "mn_task_status", "mn_task_cell_release", "mn_task_count",
    "mn_task_dict_set", "mn_task_dict_get",
    "mn_task_defer_enter", "mn_task_defer_push", "mn_task_defer_leave",
    "mn_tcp_listen", "mn_tcp_listen_host", "mn_tcp_accept", "mn_tcp_accept_timeout", "mn_tcp_connect", "mn_tcp_connect_timeout",
    "mn_tcp_read", "mn_tcp_read_timeout", "mn_tcp_write", "mn_tcp_write_timeout", "mn_tcp_close", "mn_tcp_local_port",
    "mn_udp_bind", "mn_udp_send", "mn_udp_recv", "mn_udp_close",
    "mn_tls_client", "mn_tls_client_timeout", "mn_tls_client_insecure", "mn_tls_client_insecure_timeout",
    "mn_tls_server", "mn_tls_server_timeout",
    "mn_tls_read", "mn_tls_read_timeout", "mn_tls_write", "mn_tls_write_timeout", "mn_tls_close",
    "Other",
    "Exited", "Signalled", "SpawnOutput",
  ];
  for (const n of names) {
    envSet(env, n, { tag: "builtin", name: n });
  }
  // LANG-07: nullary constructors are values, not zero-argument builtins.
  const nullaries = [
    "None", "Nil",
    "NotFound", "Permission", "Exists", "IsADirectory", "NotADirectory",
    "InvalidPath", "TooLarge", "Timeout", "TlsVerifyFailed", "Unsupported",
    "TlsHandshakeFailed", "NotExecutable", "InvalidArgument", "TooManyArguments", "TimedOut",
  ];
  for (const n of nullaries) {
    envSet(env, n, vVariant(n));
  }
}

function ioErrorToValue(err: IoError): Value {
  switch (err.tag) {
    case "Other":
      return vVariant("Other", [vInt(err.code)]);
    default:
      return vVariant(err.tag);
  }
}

function resultOk(v: Value): Value {
  return vVariant("Ok", [v]);
}

function resultErr(err: IoError): Value {
  return vVariant("Err", [ioErrorToValue(err)]);
}

function spawnErrorToValue(err: SpawnError): Value {
  return vVariant(err.tag);
}

function spawnResultErr(err: SpawnError): Value {
  return vVariant("Err", [spawnErrorToValue(err)]);
}

function spawnStatusToValue(status: SpawnStatus): Value {
  if (status.tag === "Exited") return vVariant("Exited", [vInt(BigInt(status.code))]);
  return vVariant("Signalled", [vInt(BigInt(status.signal))]);
}

/** Walk a Cons/Nil `(List Str)` into argv bytes. Returns null if malformed. */
function listStrToArgv(v: Value): Uint8Array[] | null {
  const out: Uint8Array[] = [];
  let cur: Value = v;
  while (true) {
    if (cur.tag !== "variant") return null;
    if (cur.ctor === "Nil") return out;
    if (cur.ctor !== "Cons" || cur.payloads.length !== 2) return null;
    const head = cur.payloads[0]!;
    if (head.tag !== "str") return null;
    out.push(head.bytes);
    cur = cur.payloads[1]!;
  }
}

function utf8OfScalar(cp: number): Uint8Array {
  if (!Number.isInteger(cp) || cp < 0 || cp > 0x10ffff) {
    return new Uint8Array([0xef, 0xbf, 0xbd]);
  }
  if (cp < 0x80) return new Uint8Array([cp]);
  if (cp < 0x800) return new Uint8Array([0xc0 | (cp >> 6), 0x80 | (cp & 0x3f)]);
  if (cp < 0x10000) {
    return new Uint8Array([0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f)]);
  }
  return new Uint8Array([
    0xf0 | (cp >> 18),
    0x80 | ((cp >> 12) & 0x3f),
    0x80 | ((cp >> 6) & 0x3f),
    0x80 | (cp & 0x3f),
  ]);
}

function applyBuiltin(
  name: string,
  args: Value[],
  host: Host,
  span?: Span,
): Value {
  const i63 = (n: bigint) => BigInt.asIntN(63, n);
  switch (name) {
    case "+":
      return vInt(i63((args[0] as { value: bigint }).value + (args[1] as { value: bigint }).value));
    case "-":
      return vInt(i63((args[0] as { value: bigint }).value - (args[1] as { value: bigint }).value));
    case "*":
      return vInt(i63((args[0] as { value: bigint }).value * (args[1] as { value: bigint }).value));
    case "/": {
      const d = (args[1] as { value: bigint }).value;
      if (d === 0n) throw new PanicError("division by zero", span);
      return vInt(i63((args[0] as { value: bigint }).value / d));
    }
    case "%": {
      const d = (args[1] as { value: bigint }).value;
      if (d === 0n) throw new PanicError("division by zero", span);
      return vInt(i63((args[0] as { value: bigint }).value % d));
    }
    case "<":
      return vBool((args[0] as { value: bigint }).value < (args[1] as { value: bigint }).value);
    case ">":
      return vBool((args[0] as { value: bigint }).value > (args[1] as { value: bigint }).value);
    case "<=":
      return vBool((args[0] as { value: bigint }).value <= (args[1] as { value: bigint }).value);
    case ">=":
      return vBool((args[0] as { value: bigint }).value >= (args[1] as { value: bigint }).value);
    case "show":
      return vStr(new TextEncoder().encode(showValue(args[0]!)));
    case "print": {
      const enc = new TextEncoder();
      for (const a of args) {
        if (a.tag === "str") host.writeStdout(a.bytes);
        else host.writeStdout(enc.encode(showValue(a)));
      }
      return vUnit();
    }
    case "println": {
      const enc = new TextEncoder();
      for (const a of args) {
        if (a.tag === "str") host.writeStdout(a.bytes);
        else host.writeStdout(enc.encode(showValue(a)));
      }
      host.writeStdout(new Uint8Array([0x0a]));
      return vUnit();
    }
    case "=":
      return vBool(equalValue(args[0]!, args[1]!));
    case "compare":
      return vInt(BigInt(compareValue(args[0]!, args[1]!)));
    case "dump": {
      host.writeStderr(new TextEncoder().encode(dumpValue(args[0]!) + "\n"));
      return vUnit();
    }
    case "ref":
      return { tag: "ref", cell: { value: args[0]! } };
    case "deref": {
      const r = args[0]!;
      if (r.tag !== "ref") throw new PanicError("deref of non-ref", span);
      return r.cell.value;
    }
    case "str-byte-length":
      return vInt(BigInt((args[0] as { bytes: Uint8Array }).bytes.length));
    case "str-byte":
    case "string-byte": {
      const swapped = name === "string-byte";
      const s = args[swapped ? 1 : 0] as { bytes: Uint8Array };
      const i = Number((args[swapped ? 0 : 1] as { value: bigint }).value);
      return vInt(BigInt(s.bytes[i] ?? 0));
    }
    case "str-slice":
    case "string-slice": {
      const swapped = name === "string-slice";
      const s = args[swapped ? 2 : 0] as { bytes: Uint8Array };
      const start = Number((args[swapped ? 0 : 1] as { value: bigint }).value);
      const len = Number((args[swapped ? 1 : 2] as { value: bigint }).value);
      return vStr(s.bytes.slice(start, start + len));
    }
    case "str-concat": {
      if (args.length < 1) throw new PanicError("str-concat expects at least 1 argument", span);
      let acc = (args[0] as { bytes: Uint8Array }).bytes;
      for (let i = 1; i < args.length; i++) {
        const b = (args[i] as { bytes: Uint8Array }).bytes;
        const out = new Uint8Array(acc.length + b.length);
        out.set(acc);
        out.set(b, acc.length);
        acc = out;
      }
      return vStr(acc);
    }
    case "char->str": {
      const raw = args[0] as { value: number | bigint };
      return vStr(utf8OfScalar(Number(raw.value)));
    }
    case "char-code": {
      const raw = args[0] as { value: number | bigint };
      return vInt(BigInt(raw.value));
    }
    case "char-from-code": {
      const n = (args[0] as { value: bigint }).value;
      if (n < 0n || n > 0x10ffffn || (n >= 0xd800n && n <= 0xdfffn)) {
        return vVariant("None");
      }
      return vVariant("Some", [vChar(Number(n))]);
    }
    case "map-new":
      return { tag: "map", map: mapNew() };
    case "map-get": {
      const m = args[0] as { map: ReturnType<typeof mapNew> };
      const g = mapGet(m.map, args[1]!);
      return g === undefined ? vVariant("None") : vVariant("Some", [g]);
    }
    case "map-set": {
      const m = args[0] as { map: ReturnType<typeof mapNew> };
      return { tag: "map", map: mapSet(m.map, args[1]!, args[2]!) };
    }
    case "map-has": {
      const m = args[0] as { map: ReturnType<typeof mapNew> };
      return vBool(mapHas(m.map, args[1]!));
    }
    case "map-size": {
      const m = args[0] as { map: ReturnType<typeof mapNew> };
      return vInt(mapSize(m.map));
    }
    case "map-keys": {
      const m = args[0] as { map: ReturnType<typeof mapNew> };
      const keys = mapKeys(m.map);
      let out: Value = vVariant("Nil");
      for (let i = keys.length - 1; i >= 0; i--) out = vVariant("Cons", [keys[i]!, out]);
      return out;
    }
    case "sb-new":
      return { tag: "sb", sb: sbNew() };
    case "sb-append!": {
      const sb = args[0] as { sb: ReturnType<typeof sbNew> };
      sbAppend(sb.sb, (args[1] as { bytes: Uint8Array }).bytes);
      return vUnit();
    }
    case "sb-append-byte!": {
      const sb = args[0] as { sb: ReturnType<typeof sbNew> };
      sbAppendByte(sb.sb, Number((args[1] as { value: bigint }).value));
      return vUnit();
    }
    case "sb-length": {
      const sb = args[0] as { sb: ReturnType<typeof sbNew> };
      return vInt(BigInt(sb.sb.length));
    }
    case "sb-clear!": {
      const sb = args[0] as { sb: ReturnType<typeof sbNew> };
      sbClear(sb.sb);
      return vUnit();
    }
    case "sb-to-str": {
      const sb = args[0] as { sb: ReturnType<typeof sbNew> };
      return vStr(sbToStr(sb.sb).slice());
    }
    case "sb-take-str!": {
      const sb = args[0] as { sb: ReturnType<typeof sbNew> };
      return vStr(sbTakeStr(sb.sb));
    }
    case "Some":
      return vVariant("Some", [args[0]!]);
    case "Ok":
      return vVariant("Ok", [args[0]!]);
    case "Err":
      return vVariant("Err", [args[0]!]);
    case "Cons":
      return vVariant("Cons", [args[0]!, args[1]!]);
    case "exit": {
      const code = Number((args[0] as { value: bigint }).value);
      return host.exit(code);
    }
    case "arg-count":
      return vInt(BigInt(host.argv.length));
    case "arg": {
      const i = Number((args[0] as { value: bigint }).value);
      if (i < 0 || i >= host.argv.length) {
        throw new PanicError(`arg index out of range: ${i}`, span);
      }
      return vStr(new TextEncoder().encode(host.argv[i]!));
    }
    case "write": {
      const fd = Number((args[0] as { value: bigint }).value);
      const s = args[1] as { bytes: Uint8Array };
      const w = host.writeFd(fd, s.bytes);
      return w.ok ? resultOk(vUnit()) : resultErr(w.error);
    }
    case "read-file": {
      const path = new TextDecoder().decode((args[0] as { bytes: Uint8Array }).bytes);
      const r = host.readFile(path);
      return r.ok ? resultOk(vStr(r.bytes)) : resultErr(r.error);
    }
    case "read-line": {
      const fd = Number((args[0] as { value: bigint }).value);
      const r = host.readLine(fd);
      return r.ok ? resultOk(vStr(r.bytes)) : resultErr(r.error);
    }
    case "f+":
    case "f-":
    case "f*":
    case "f/": {
      const x = (args[0] as { value: number }).value;
      const y = (args[1] as { value: number }).value;
      const value = name === "f+" ? x + y : name === "f-" ? x - y : name === "f*" ? x * y : x / y;
      return { tag: "float", value: canonicalFloat(value) };
    }
    case "f<":
    case "f<=":
    case "f>":
    case "f>=": {
      const c = compareValue(args[0]!, args[1]!);
      const ok =
        name === "f<" ? c < 0 : name === "f<=" ? c <= 0 : name === "f>" ? c > 0 : c >= 0;
      return vBool(ok);
    }
    case "float-parse-decimal":
      return { tag: "float", value: parseDecimal((args[0] as { bytes: Uint8Array }).bytes) };
    case "float-is-nan":
      return vBool(isNan((args[0] as { value: number }).value));
    case "float-is-infinite":
      return vBool(isInfinite((args[0] as { value: number }).value));
    case "float-to-int-trunc":
      return vInt(toIntTrunc((args[0] as { value: number }).value));
    case "float-sqrt":
      return { tag: "float", value: floatSqrt((args[0] as { value: number }).value) };
    case "float-floor":
      return { tag: "float", value: floatFloor((args[0] as { value: number }).value) };
    case "float-ceil":
      return { tag: "float", value: floatCeil((args[0] as { value: number }).value) };
    case "float-round":
      return { tag: "float", value: floatRound((args[0] as { value: number }).value) };
    case "float-trunc":
      return { tag: "float", value: floatTrunc((args[0] as { value: number }).value) };
    case "write-file": {
      const path = new TextDecoder().decode((args[0] as { bytes: Uint8Array }).bytes);
      const data = (args[1] as { bytes: Uint8Array }).bytes;
      const w = host.writeFile(path, data);
      return w.ok ? resultOk(vUnit()) : resultErr(w.error);
    }
    case "getenv": {
      const name = new TextDecoder().decode((args[0] as { bytes: Uint8Array }).bytes);
      const v = host.getenv(name);
      return v === null ? vVariant("None") : vVariant("Some", [vStr(new TextEncoder().encode(v))]);
    }
    case "exists": {
      const path = new TextDecoder().decode((args[0] as { bytes: Uint8Array }).bytes);
      return vBool(host.exists(path));
    }
    case "isatty": {
      const fd = Number((args[0] as { value: bigint }).value);
      return vBool(host.isatty(fd));
    }
    case "mtime": {
      const path = new TextDecoder().decode((args[0] as { bytes: Uint8Array }).bytes);
      return vInt(host.mtime(path));
    }
    case "cwd":
      return vStr(new TextEncoder().encode(host.cwd()));
    case "ensure-dir": {
      const path = new TextDecoder().decode((args[0] as { bytes: Uint8Array }).bytes);
      return vBool(host.ensureDir(path));
    }
    case "list-dir": {
      const path = new TextDecoder().decode((args[0] as { bytes: Uint8Array }).bytes);
      const listed = host.listDir(path);
      if (!listed.ok) return resultErr(listed.error);
      return resultOk(vStr(new TextEncoder().encode(listed.names.join("\n"))));
    }
    case "realpath": {
      const path = new TextDecoder().decode((args[0] as { bytes: Uint8Array }).bytes);
      return vStr(new TextEncoder().encode(host.realpath(path)));
    }
    case "now-ms":
      return vInt(host.nowMs());
    case "remove": {
      const path = new TextDecoder().decode((args[0] as { bytes: Uint8Array }).bytes);
      return vBool(host.remove(path));
    }
    case "is-dir": {
      const path = new TextDecoder().decode((args[0] as { bytes: Uint8Array }).bytes);
      return vBool(host.isDir(path));
    }
    case "rename": {
      const from = new TextDecoder().decode((args[0] as { bytes: Uint8Array }).bytes);
      const to = new TextDecoder().decode((args[1] as { bytes: Uint8Array }).bytes);
      const w = host.rename(from, to);
      return w.ok ? resultOk(vUnit()) : resultErr(w.error);
    }
    case "spawn": {
      const argv = listStrToArgv(args[0]!);
      if (argv === null) throw new PanicError("spawn: expected (List Str)", span);
      const r = host.spawn(argv);
      return r.ok
        ? resultOk(spawnStatusToValue(r.status))
        : spawnResultErr(r.error);
    }
    case "spawn-capture": {
      const argv = listStrToArgv(args[0]!);
      if (argv === null) throw new PanicError("spawn-capture: expected (List Str)", span);
      const stdin = (args[1] as { bytes: Uint8Array }).bytes;
      const r = host.spawnCapture(argv, stdin);
      if (!r.ok) return spawnResultErr(r.error);
      return resultOk({
        tag: "record",
        name: "SpawnOutput",
        fields: [spawnStatusToValue(r.status), vStr(r.stdout), vStr(r.stderr)],
        fieldNames: ["status", "stdout", "stderr"],
      });
    }
    case "spawn-capture-timeout": {
      const argv = listStrToArgv(args[0]!);
      if (argv === null) {
        throw new PanicError("spawn-capture-timeout: expected (List Str)", span);
      }
      const stdin = (args[1] as { bytes: Uint8Array }).bytes;
      const timeoutMs = args[2]!;
      if (timeoutMs.tag !== "int") {
        throw new PanicError("spawn-capture-timeout: expected Int", span);
      }
      const r = host.spawnCaptureTimeout(
        argv,
        stdin,
        Number(timeoutMs.value),
      );
      if (!r.ok) return spawnResultErr(r.error);
      return resultOk({
        tag: "record",
        name: "SpawnOutput",
        fields: [spawnStatusToValue(r.status), vStr(r.stdout), vStr(r.stderr)],
        fieldNames: ["status", "stdout", "stderr"],
      });
    }
    case "Exited":
      return vVariant("Exited", [args[0]!]);
    case "Signalled":
      return vVariant("Signalled", [args[0]!]);
    case "SpawnOutput":
      return {
        tag: "record",
        name: "SpawnOutput",
        fields: [args[0]!, args[1]!, args[2]!],
        fieldNames: ["status", "stdout", "stderr"],
      };
    case "Other":
      return vVariant("Other", [args[0]!]);
    case "mn_task_spawn":
      return taskSpawn(args[0]!);
    case "mn_task_self":
      return taskSelf();
    case "mn_task_suspend_for_test":
      return taskSuspendForTest();
    case "mn_task_resume": {
      const id = args[0]!;
      if (id.tag !== "int") throw new PanicError("mn_task_resume: expected Int", span);
      return taskResume(id.value, host);
    }
    case "mn_task_join": {
      const id = args[0]!;
      if (id.tag !== "int") throw new PanicError("mn_task_join: expected Int", span);
      return taskJoin(id.value, host);
    }
    case "mn_task_cancel": {
      const id = args[0]!;
      if (id.tag !== "int") throw new PanicError("mn_task_cancel: expected Int", span);
      return taskCancel(id.value, host);
    }
    case "mn_task_yield":
      return taskYield(host);
    case "mn_task_wait_new":
      return taskWaitNew();
    case "mn_task_wait": {
      const id = args[0]!;
      if (id.tag !== "int") throw new PanicError("mn_task_wait: expected Int", span);
      return taskWait(id.value, host);
    }
    case "mn_task_wait_until": {
      const id = args[0]!;
      const dl = args[1]!;
      if (id.tag !== "int" || dl.tag !== "int") {
        throw new PanicError("mn_task_wait_until: expected Int Int", span);
      }
      return taskWaitUntil(id.value, dl.value, host);
    }
    case "mn_task_sleep_ms": {
      const ms = args[0]!;
      if (ms.tag !== "int") throw new PanicError("mn_task_sleep_ms: expected Int", span);
      return taskSleepMs(ms.value, host);
    }
    case "mn_task_join_timeout": {
      const id = args[0]!;
      const ms = args[1]!;
      if (id.tag !== "int" || ms.tag !== "int") {
        throw new PanicError("mn_task_join_timeout: expected Int Int", span);
      }
      return taskJoinTimeout(id.value, ms.value, host);
    }
    case "mn_mono_ms":
      return taskMonoMs();
    case "mn_task_notify": {
      const id = args[0]!;
      if (id.tag !== "int") throw new PanicError("mn_task_notify: expected Int", span);
      return taskNotify(id.value, host);
    }
    case "mn_task_notify_all": {
      const id = args[0]!;
      if (id.tag !== "int") throw new PanicError("mn_task_notify_all: expected Int", span);
      return taskNotifyAll(id.value, host);
    }
    case "mn_task_release": {
      const id = args[0]!;
      if (id.tag !== "int") throw new PanicError("mn_task_release: expected Int", span);
      return taskRelease(id.value, host);
    }
    case "mn_task_status": {
      const id = args[0]!;
      if (id.tag !== "int") throw new PanicError("mn_task_status: expected Int", span);
      return taskStatus(id.value);
    }
    case "mn_task_cell_release": {
      const id = args[0]!;
      if (id.tag !== "int") throw new PanicError("mn_task_cell_release: expected Int", span);
      return taskCellRelease(id.value);
    }
    case "mn_task_count": {
      const kind = args[0]!;
      if (kind.tag !== "int") throw new PanicError("mn_task_count: expected Int", span);
      return taskCount(kind.value);
    }
    case "mn_task_dict_set": {
      if (args.length < 2) throw new PanicError("mn_task_dict_set: arity", span);
      return taskDictSet(args[0]!, args[1]!);
    }
    case "mn_task_dict_get": {
      if (args.length < 1) throw new PanicError("mn_task_dict_get: arity", span);
      return taskDictGet(args[0]!);
    }
    case "mn_task_defer_enter":
      return taskDeferEnter();
    case "mn_task_defer_push": {
      if (args.length < 1) throw new PanicError("mn_task_defer_push: arity", span);
      return taskDeferPush(args[0]!);
    }
    case "mn_task_defer_leave":
      return taskDeferLeave(host);
    /* Native-only networking (CONC-10): Result ops return Err(Unsupported);
     * Unit closes are inert no-ops (no fd to release under inter). */
    case "mn_tcp_listen":
    case "mn_tcp_listen_host":
    case "mn_tcp_accept":
    case "mn_tcp_accept_timeout":
    case "mn_tcp_connect":
    case "mn_tcp_connect_timeout":
    case "mn_tcp_read":
    case "mn_tcp_read_timeout":
    case "mn_tcp_write":
    case "mn_tcp_write_timeout":
    case "mn_tcp_local_port":
    case "mn_udp_bind":
    case "mn_udp_send":
    case "mn_udp_recv":
    case "mn_tls_client":
    case "mn_tls_client_timeout":
    case "mn_tls_client_insecure":
    case "mn_tls_client_insecure_timeout":
    case "mn_tls_server":
    case "mn_tls_server_timeout":
    case "mn_tls_read":
    case "mn_tls_read_timeout":
    case "mn_tls_write":
    case "mn_tls_write_timeout":
      return resultErr({ tag: "Unsupported" });
    case "mn_tcp_close":
    case "mn_udp_close":
    case "mn_tls_close":
      return vUnit();
    default:
      throw new PanicError(`unknown builtin ${name}`, span);
  }
}
