# LIB-04 sort timings

Measured on 27 December 2026. Replace the insertion sorts behind `List.sort`,
`List.sort-by`, and the compiler's static pool with a stable O(n log n) merge sort.
The pool sort is not measurable in the compiler's self-compile total; the synthetic
pool benchmark and the 100k list benchmarks show the change.

## Result

| Workload | Before (insertion sort) | After (merge sort) | Threshold |
|---|---:|---:|---:|
| Self-compile `src/mn.mnd` (interpreter `emit`, 193 pool literals) | 111.4 s | 110.7 s | no regression |
| `pool-dump` over 2,000 distinct `Str` literals (in-process host run) | 7.40 / 7.73 / 8.61 s | 4.65 / 5.09 / 5.29 s | 6.5 s in `tests/bench/sort.test.ts` |
| `List.sort` + `List.sort-by` over 100,000 `Int`s, interpreter | n/a (O(n²), hours) | ~18.6 s | 60 s |
| `List.sort` + `List.sort-by` over 100,000 `Int`s, native `-O2` | n/a (O(n²), hours) | ~1.2 s | 5 s |

The synthetic-pool row is repeated in-process host runs of
`src/tools/pool-dump.mnd` over the same generated file; the three numbers on each
side are samples. The bench test's pool case warms the current tree and finishes
in about 3.2–4.6 s, and its 6.5 s threshold fails the old sort.
The CLI-spawn measurement over the same generated file moved from 6.72 s to
5.72 s (two 5.72/5.74 s runs after the pool change).

## Self-compile

Command, run from the repository root:

```
bun run host/src/cli/menard.ts run src/mn.mnd -- emit src/mn.mnd /tmp/lib04/after.bc
```

The baseline was 111.40 s (4,708,356 bytes of bitcode); the merge-sort tree is
110.73 s (4,715,900 bytes). The compiler's static pool for `src/mn.mnd` has
only 193 unique literals, and `pool-dump` over the same source takes 2.2–2.5 s
including parsing. The pool sort is therefore **not measurable in the total**:
a fresh baseline worktree re-measured in the same session at 121.6 s, so
run-to-run noise on this machine is larger than any pool-sort contribution.
Compile time is dominated by interpreting the compiler, not by sorting the pool.
The generated pool output is byte-for-byte identical before and after (`cmp`
against both the 2,000-literal dump and the 193-line `src/mn.mnd` dump).

## 100,000-element list sort

`tests/bench/sort.test.ts` builds descending and ascending `Int` lists and times
`List.sort(desc)` plus `List.sort-by(fn (n) = 0 - n, asc)`. The interpreter test
runs in-process through `host/src/interp/pipeline.ts` and measures about 18.6 s.
The native test emits the generated program with stage0, compiles the runtime
and links with the production flags (`-O2 -std=c11 -D_DEFAULT_SOURCE`), then
times only the child process: about 1.2 s. The old insertion sort makes about
5 billion comparisons on this input, so it cannot pass either threshold.

## Correctness

- `stdlib/list.test.mnd`: 73 passed, including the two named stability tests.
- `tests/phase2/sort.test.ts` + `float-order.test.ts`: 7 passed; interpreter
  stdout is pinned, including `[-inf, -1.0, -0.0, 0.0, 1.0, inf, nan]`.
- `tests/bench/sort.test.ts`: both benchmark cases pass (2 pass).
- Pool golden output: byte-identical (`cmp` and `src/pool/pool.test.mnd`).
- `docs/menard-spec.md` §2.11.O is untouched; the static-pool canonical order is
  unchanged.

## Machine

Apple M4, 10 cores, 24 GiB. macOS 27.0.1 (build 26A434).

```
Homebrew clang version 23.1.8
Target: arm64-apple-darwin27.0.0
bun 1.4.5
```

Runs were serial except where noted; `/usr/bin/time -p` reports the child-process
wall time (`real`). The native benchmark's compile and link times are excluded
from its timed run.
