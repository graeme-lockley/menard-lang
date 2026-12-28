/**
 * Shared helpers for TOOL-05 CLI tests: resolve a native `mn` (fresh `./mn`
 * when it supports `doc`, otherwise a temporary stage0 build), and start/shut
 * down `mn doc` on an ephemeral port with stdout piped (so no browser opens).
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export const ROOT = join(import.meta.dir, "../..");
export const HOST = join(ROOT, "host/src/cli/menard.ts");
export const MN = join(ROOT, "mn");

const tempDirs: string[] = [];
let builtMn: string | null = null;

export function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

export function cleanupTempDirs(): void {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
  tempDirs.length = 0;
}

export function writeFixture(prefix: string, files: Record<string, string>): string {
  const base = tempDir(prefix);
  for (const [rel, content] of Object.entries(files)) {
    const path = join(base, rel);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }
  return base;
}

export function hasClang(): boolean {
  return Bun.which("clang") !== null;
}

/** A native `mn` binary that knows `doc`; null only when neither ./mn nor clang works. */
export function ensureMn(): string | null {
  if (builtMn) return builtMn;
  if (existsSync(MN)) {
    const help = spawnSync(MN, ["--help"], {
      cwd: ROOT,
      encoding: "utf-8",
      timeout: 15_000,
    });
    if (help.status === 0 && (help.stdout ?? "").includes("doc")) return MN;
  }
  if (!hasClang()) return null;
  const out = join(tempDir("menard-doc-mn-"), "mn");
  const built = spawnSync(
    process.execPath,
    ["run", HOST, "run", "src/mn.mnd", "--", "build", "src/mn.mnd", "-o", out, "--clean"],
    {
      cwd: ROOT,
      encoding: "utf-8",
      timeout: 300_000,
    },
  );
  if (built.status !== 0) {
    throw new Error(`failed to build mn for doc tests:\n${built.stdout}\n${built.stderr}`);
  }
  builtMn = out;
  return out;
}

export type RunningDoc = {
  url: string;
  child: ReturnType<typeof spawn>;
  stdout: () => string;
  stderr: () => string;
  stop: () => Promise<number | null>;
};

export function startDoc(
  exe: string,
  cwd: string,
  args: string[] = [],
): Promise<RunningDoc> {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, ["doc", "--port", "0", "--no-open", ...args], {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill("SIGKILL");
      reject(new Error(`mn doc did not print URL; stdout=${stdout} stderr=${stderr}`));
    }, 15_000);
    child.stderr!.setEncoding("utf-8");
    child.stderr!.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.stdout!.setEncoding("utf-8");
    child.stdout!.on("data", (chunk: string) => {
      stdout += chunk;
      if (settled) return;
      const newline = stdout.indexOf("\n");
      if (newline === -1) return;
      settled = true;
      clearTimeout(timer);
      const url = stdout.slice(0, newline).trim();
      let stopping: Promise<number | null> | null = null;
      const stop = () => {
        if (!stopping) {
          stopping = new Promise<number | null>((done) => {
            if (child.exitCode !== null || child.signalCode !== null) {
              done(child.exitCode);
              return;
            }
            const killer = setTimeout(() => child.kill("SIGKILL"), 2000);
            child.once("exit", (code) => {
              clearTimeout(killer);
              done(code);
            });
            child.kill("SIGTERM");
          });
        }
        return stopping;
      };
      resolve({
        url,
        child,
        stdout: () => stdout,
        stderr: () => stderr,
        stop,
      });
    });
    child.once("exit", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error(`mn doc exited early (${code}); stdout=${stdout} stderr=${stderr}`));
    });
  });
}
