import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

export const ROOT = join(import.meta.dir, "../..");
export const MN = join(ROOT, "mn");

export interface RunResult {
  status: number | null;
  stdout: string;
  stderr: string;
}

export interface RunOptions {
  cwd?: string;
  env?: Record<string, string | undefined>;
  input?: string;
  timeout?: number;
}

/** The native driver must exist; tests fail loudly rather than skip. */
export function requireMn(): string {
  if (!existsSync(MN)) {
    throw new Error("tests/repl requires ./mn: run `make` first");
  }
  return MN;
}

function envWith(extra?: Record<string, string | undefined>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  if (extra) {
    for (const [key, value] of Object.entries(extra)) {
      if (value === undefined) delete env[key];
      else env[key] = value;
    }
  }
  return env;
}

export function runCmd(cmd: string, args: string[], options: RunOptions = {}): RunResult {
  const result = spawnSync(cmd, args, {
    cwd: options.cwd ?? ROOT,
    env: envWith(options.env),
    input: options.input,
    encoding: "utf-8",
    timeout: options.timeout ?? 60000,
  });
  return {
    status: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

export function runMn(args: string[], options: RunOptions = {}): RunResult {
  return runCmd(requireMn(), args, options);
}

export function runEval(
  file: string,
  expr: string,
  options: RunOptions & { json?: boolean } = {},
): RunResult {
  const args = ["eval"];
  if (options.json) args.push("--json");
  args.push(file, expr);
  return runMn(args, options);
}

export function runRepl(
  file: string | null,
  input: string,
  options: RunOptions = {},
): RunResult {
  const args = ["repl"];
  if (file !== null) args.push(file);
  return runMn(args, { ...options, input });
}

export function runInter(file: string, options: RunOptions = {}): RunResult {
  return runMn(["inter", file], options);
}

/** Bytes of stdout for scripts that should be byte-identical. */
export function canonicalOutput(text: string): string {
  return text.replace(/\r\n/g, "\n");
}

export interface TempDir {
  dir: string;
  path: (name: string) => string;
  write: (name: string, content: string) => string;
  cleanup: () => void;
}

export function tempDir(prefix = "menard-repl-"): TempDir {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  return {
    dir,
    path: (name) => join(dir, name),
    write(name, content) {
      const file = join(dir, name);
      writeFileSync(file, content);
      return file;
    },
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}

export function withTempDir<T>(fn: (t: TempDir) => T): T {
  const t = tempDir();
  try {
    return fn(t);
  } finally {
    t.cleanup();
  }
}
