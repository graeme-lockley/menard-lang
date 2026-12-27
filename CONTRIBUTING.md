# Contributing to Menard

## Prerequisites

- [Bun](https://bun.sh) 1.4.2
- Make
- clang (LLVM 17 or newer; developed against Homebrew clang 23 on arm64 macOS)

Install the host dependencies and bootstrap the compiler from a clean checkout:

```bash
cd host && bun install --frozen-lockfile && cd ..
make bootstrap
```

The one-page language reference is [docs/reference.md](docs/reference.md); the
build and test commands are in [AGENTS.md](AGENTS.md#build-and-test).

## Changing the language

Changing the language checklist:
[AGENTS.md#changing-the-language](AGENTS.md#changing-the-language)

## Formatting and commits

Format `.mnd` files with `mn fmt` (or `bun run host/src/cli/menard.ts fmt`);
`make fmt-check` verifies the canonical style in
[docs/formatting.md](docs/formatting.md). Commits use Conventional Commits
with a `Card: <guid>` footer; see [docs/decisions.md](docs/decisions.md) for
why the language is shaped this way.

## Questions

Open an issue on the [Menard repository](https://github.com/graemelockley/menard-lang/issues)
or read the work-tracking notes in [.ai-harness/README.md](.ai-harness/README.md).
