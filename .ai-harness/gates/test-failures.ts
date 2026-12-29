// Extract failing bun test names from a captured `make test` log.
//
// Interface: `failingTestNames(log)` maps a log string to the distinct failing
// test names in first-seen order. The CLI adapter prints one name per line.

const ANSI_CSI = /\x1b\[[0-9;?]*[ -/]*[@-~]/g;
const FAIL_PREFIX = /^\s*(?:\(fail\)|✗)\s+/;
const DURATION_SUFFIX = /\s+\[\d+(?:\.\d+)?(?:ns|µs|us|ms|s)\]\s*$/;

export function failingTestNames(log: string): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const rawLine of log.split(/\r?\n/)) {
    const line = rawLine.replace(ANSI_CSI, "");
    const prefix = FAIL_PREFIX.exec(line);
    if (!prefix) continue;
    const name = line.slice(prefix[0].length).replace(DURATION_SUFFIX, "").trim();
    if (name === "" || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names;
}

if (import.meta.main) {
  const path = process.argv[2];
  if (!path) {
    console.error("usage: bun run test-failures.ts <log-file>");
    process.exit(1);
  }
  const log = await Bun.file(path).text();
  const names = failingTestNames(log);
  if (names.length > 0) {
    process.stdout.write(names.join("\n") + "\n");
  }
}
