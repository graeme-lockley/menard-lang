import { describe, expect, test } from "bun:test";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { MN, requireMn, tempDir } from "./helpers";

requireMn();

interface Timing {
  startupMs: number;
  evalMs: number;
}

function measureOnce(history: string): Promise<Timing> {
  return new Promise((resolve, reject) => {
    const started = performance.now();
    const child = spawn(MN, ["repl"], {
      cwd: join(import.meta.dir, "../.."),
      env: { ...process.env, MENARD_HISTORY: history },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let startupAt = -1;
    let evalAt = -1;
    let evalSentAt = -1;
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`mn repl timed out; stdout=${JSON.stringify(stdout)} stderr=${stderr}`));
    }, 10000);
    child.stdout.setEncoding("utf-8");
    child.stderr.setEncoding("utf-8");
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
      if (startupAt < 0 && stdout.includes("mn> ")) {
        startupAt = performance.now();
        evalSentAt = performance.now();
        child.stdin.write("1 + 2\n");
      } else if (startupAt >= 0 && evalAt < 0 && stdout.includes("3\nmn> ")) {
        evalAt = performance.now();
        child.stdin.write(":quit\n");
      }
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(`mn repl exited ${code}; stderr=${stderr}`));
        return;
      }
      if (startupAt < 0 || evalAt < 0) {
        reject(new Error(`mn repl did not reach prompts; stdout=${JSON.stringify(stdout)}`));
        return;
      }
      resolve({ startupMs: startupAt - started, evalMs: evalAt - evalSentAt });
    });
  });
}

function median(xs: number[]): number {
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]!;
}

describe("mn repl performance", () => {
  test("repl startup and small expression evaluation meet thresholds", async () => {
    const t = tempDir();
    try {
      const history = t.path("history");
      const startup: number[] = [];
      const evals: number[] = [];
      for (let i = 0; i < 5; i++) {
        const timings = await measureOnce(history);
        startup.push(timings.startupMs);
        evals.push(timings.evalMs);
      }
      const medianStartup = median(startup);
      const medianEval = median(evals);
      expect(medianStartup).toBeLessThan(200);
      expect(medianEval).toBeLessThan(50);
    } finally {
      t.cleanup();
    }
  }, 30000);
});
